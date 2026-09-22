import type { Sandbox } from "@vercel/sandbox";
import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "../../db/client";
import { withTransaction } from "../../db/client";
import { workbenchRuns } from "../../db/schema";
import { cancel, schedule } from "../../scheduler";
import {
  WORKBENCH_MAX_SHARED_PORTS,
  WORKBENCH_SANDBOX_PORTS,
  WORKBENCH_SHARE_TTL_MS,
} from "../../workbench";
import { requireWorkbenchTurnCapability } from "../auth-helpers";
import { registerJob } from "../jobs";
import { getWorkbenchSandbox, isMissingSandboxError } from "./sandbox";
import { IDLE_STOP_DELAY_MS, scheduleStopIdleSandbox } from "./turn-state";

export const EXPIRE_SHARED_INSTANCE_JOB = "workbench.expireSharedInstance";

const DHIS2_WEB_PORT = 8080;

const ROUTE_SYNC_ATTEMPTS = 3;

const MAX_PORT = 65_535;

const expireSharedInstanceArgsSchema = z.object({
  expiresAt: z.number(),
  port: z.number(),
  runId: z.string(),
});

interface SharedPortArgs {
  port: number;
  runId: string;
}

interface ShareArgs {
  port?: number;
  turnId: string;
  workflowToken: string;
}

const getRun = async (db: Db, runId: string) => {
  const [run] = await db
    .select()
    .from(workbenchRuns)
    .where(eq(workbenchRuns.id, runId))
    .limit(1);

  return run ?? null;
};

export const authorizeShare = async (
  db: Db,
  args: { turnId: string; workflowToken: string }
): Promise<{ runId: string }> => {
  const turn = await requireWorkbenchTurnCapability(
    db,
    args.turnId,
    args.workflowToken
  );

  if (turn.status !== "running") {
    throw new Error("This turn is no longer active");
  }

  const run = await getRun(db, turn.runId);

  if (!run) {
    throw new Error("Run not found");
  }

  if (run.status === "ended" || run.status === "failed") {
    throw new Error("The run's sandbox no longer exists");
  }

  return { runId: run.id };
};

export const shareRecordExpiresAt = async (
  db: Db,
  args: SharedPortArgs
): Promise<number | null> => {
  const run = await getRun(db, args.runId);

  return (
    run?.sharedInstances.find((instance) => instance.port === args.port)
      ?.expiresAt ?? null
  );
};

export const recordSharedInstance = async (
  db: Db,
  args: SharedPortArgs & { expiresAt: number; url: string }
): Promise<void> => {
  const run = await getRun(db, args.runId);

  if (
    !run ||
    run.status === "ended" ||
    run.status === "failed" ||
    run.cleanupKind
  ) {
    throw new Error("The run's sandbox no longer exists");
  }

  const retained = run.sharedInstances.filter(
    (instance) => instance.port !== args.port
  );

  const liveShares = retained.filter(
    (instance) => instance.expiresAt > Date.now()
  );

  if (liveShares.length >= WORKBENCH_MAX_SHARED_PORTS) {
    throw new Error(
      `A run can share at most ${WORKBENCH_MAX_SHARED_PORTS} ports at once`
    );
  }

  await db
    .update(workbenchRuns)
    .set({
      sharedInstances: [
        ...retained,
        {
          expiresAt: args.expiresAt,
          port: args.port,
          sharedAt: Date.now(),
          url: args.url,
        },
      ],
    })
    .where(eq(workbenchRuns.id, args.runId));
  await schedule(
    db,
    EXPIRE_SHARED_INSTANCE_JOB,
    { expiresAt: args.expiresAt, port: args.port, runId: args.runId },
    Math.max(0, args.expiresAt - Date.now())
  );
};

export const removeSharedInstance = async (
  db: Db,
  args: SharedPortArgs
): Promise<void> => {
  const run = await getRun(db, args.runId);

  if (!run) {
    return;
  }

  const remaining = run.sharedInstances.filter(
    (instance) => instance.port !== args.port
  );

  let { idleStopJobId } = run;

  if (
    run.idleStopJobId &&
    run.status === "idle" &&
    run.lastTurnFinishedAt !== null
  ) {
    await cancel(db, run.idleStopJobId);

    const sharedUntil = Math.max(
      0,
      ...remaining.map((instance) => instance.expiresAt)
    );

    const deadline = Math.max(
      run.lastTurnFinishedAt + IDLE_STOP_DELAY_MS,
      sharedUntil
    );

    idleStopJobId = await scheduleStopIdleSandbox(
      db,
      { idleSince: run.lastTurnFinishedAt, runId: args.runId },
      Math.max(0, deadline - Date.now())
    );
  }

  await db
    .update(workbenchRuns)
    .set({ idleStopJobId, sharedInstances: remaining })
    .where(eq(workbenchRuns.id, args.runId));
};

export const removeExpiredSharedInstance = async (
  db: Db,
  args: SharedPortArgs & { expiresAt: number }
): Promise<boolean> => {
  const run = await getRun(db, args.runId);

  const current = run?.sharedInstances.find(
    (instance) => instance.port === args.port
  );

  if (!(run && current && current.expiresAt === args.expiresAt)) {
    return false;
  }

  await db
    .update(workbenchRuns)
    .set({
      sharedInstances: run.sharedInstances.filter(
        (instance) => instance.port !== args.port
      ),
    })
    .where(eq(workbenchRuns.id, args.runId));

  return true;
};

const validSharePort = (port: number): void => {
  if (!(Number.isInteger(port) && port >= 1 && port <= MAX_PORT)) {
    throw new Error(`Invalid port: ${port}`);
  }

  if (WORKBENCH_SANDBOX_PORTS.some((reservedPort) => reservedPort === port)) {
    throw new Error(
      `Port ${port} is reserved by the agent bridge and cannot be shared`
    );
  }
};

const hasAllPorts = (sandbox: Sandbox, ports: number[]): boolean => {
  const exposed = new Set(sandbox.routes.map((route) => route.port));

  return ports.every((port) => exposed.has(port));
};

const syncExposedPorts = async (
  runId: string,
  desired: (exposed: number[]) => number[],
  satisfied: (sandbox: Sandbox) => boolean
): Promise<Sandbox> => {
  let sandbox = await getWorkbenchSandbox(runId);

  for (let attempt = 0; attempt < ROUTE_SYNC_ATTEMPTS; attempt += 1) {
    if (satisfied(sandbox)) {
      return sandbox;
    }

    const exposed = sandbox.routes.map((route) => route.port);
    await sandbox.update({ ports: desired(exposed) });
    sandbox = await getWorkbenchSandbox(runId);
  }

  return sandbox;
};

const exposePort = async (runId: string, port: number): Promise<Sandbox> =>
  await syncExposedPorts(
    runId,
    (exposed) => (exposed.includes(port) ? exposed : [...exposed, port]),
    (current) => hasAllPorts(current, [port])
  );

const withdrawPort = async (runId: string, port: number): Promise<Sandbox> =>
  await syncExposedPorts(
    runId,
    (exposed) => exposed.filter((routePort) => routePort !== port),
    (current) => !hasAllPorts(current, [port])
  );

export const shareInstance = async (db: Db, args: ShareArgs) => {
  const port = args.port ?? DHIS2_WEB_PORT;

  const { runId } = await authorizeShare(db, {
    turnId: args.turnId,
    workflowToken: args.workflowToken,
  });

  validSharePort(port);

  let sandbox: Sandbox;

  try {
    sandbox = await exposePort(runId, port);
  } catch (error) {
    if (isMissingSandboxError(error)) {
      throw new Error("The run's sandbox no longer exists", { cause: error });
    }

    throw error;
  }

  if (!hasAllPorts(sandbox, [port])) {
    throw new Error(`Port ${port} could not be exposed on the sandbox`);
  }

  const url = sandbox.domain(port);
  const expiresAt = Date.now() + WORKBENCH_SHARE_TTL_MS;

  try {
    await withTransaction(
      db,
      async (tx) =>
        await recordSharedInstance(tx, { expiresAt, port, runId, url })
    );
  } catch (error) {
    try {
      await withdrawPort(runId, port);
    } catch {
      throw error;
    }

    throw error;
  }

  try {
    await exposePort(runId, port);
  } catch (error) {
    if (!isMissingSandboxError(error)) {
      throw error;
    }
  }

  return { expiresAt, port, url };
};

export const unshareInstance = async (db: Db, args: ShareArgs) => {
  const port = args.port ?? DHIS2_WEB_PORT;

  const { runId } = await authorizeShare(db, {
    turnId: args.turnId,
    workflowToken: args.workflowToken,
  });

  validSharePort(port);

  try {
    await withdrawPort(runId, port);
  } catch (error) {
    if (!isMissingSandboxError(error)) {
      throw error;
    }
  }

  await withTransaction(
    db,
    async (tx) => await removeSharedInstance(tx, { port, runId })
  );

  return { port };
};

export const expireSharedInstance = async (
  db: Db,
  args: SharedPortArgs & { expiresAt: number }
): Promise<void> => {
  const stored = await shareRecordExpiresAt(db, args);

  if (stored !== args.expiresAt) {
    return;
  }

  const removed = await withTransaction(
    db,
    async (tx) => await removeExpiredSharedInstance(tx, args)
  );

  if (!removed) {
    return;
  }

  try {
    await withdrawPort(args.runId, args.port);
  } catch (error) {
    if (!isMissingSandboxError(error)) {
      throw error;
    }

    return;
  }

  const renewed = await shareRecordExpiresAt(db, args);

  if (renewed === null) {
    return;
  }

  try {
    await exposePort(args.runId, args.port);
  } catch (error) {
    if (!isMissingSandboxError(error)) {
      throw error;
    }
  }
};

registerJob(EXPIRE_SHARED_INSTANCE_JOB, async (db, args) => {
  await expireSharedInstance(db, expireSharedInstanceArgsSchema.parse(args));
});
