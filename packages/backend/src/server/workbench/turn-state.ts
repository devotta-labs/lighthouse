import { and, asc, desc, eq } from "drizzle-orm";

import type { Db } from "../../db/client";
import type { WorkbenchRun, WorkbenchTurn } from "../../db/schema";
import { workbenchRuns, workbenchTurns } from "../../db/schema";
import { cancel, schedule } from "../../scheduler";
import { harnessDisabledError } from "../../trpc/routers/harness-settings";

export const IDLE_STOP_DELAY_MS = 30 * 60 * 1000;

export const TURN_LIMIT = 200;

export const STOP_IDLE_SANDBOX_JOB = "workbench.stopIdleSandbox";

export interface StopIdleSandboxArgs {
  idleSince: number;
  recoverBefore?: number;
  runId: string;
}

export const scheduleStopIdleSandbox = async (
  db: Db,
  args: StopIdleSandboxArgs,
  delayMs: number
): Promise<string> =>
  await schedule(db, STOP_IDLE_SANDBOX_JOB, { ...args }, delayMs);

export const nextTurnIndex = async (db: Db, runId: string): Promise<number> => {
  const [latest] = await db
    .select({ index: workbenchTurns.index })
    .from(workbenchTurns)
    .where(eq(workbenchTurns.runId, runId))
    .orderBy(desc(workbenchTurns.index))
    .limit(1);

  const index = (latest?.index ?? 0) + 1;

  if (index > TURN_LIMIT) {
    throw new Error(`A Workbench run supports at most ${TURN_LIMIT} turns`);
  }

  return index;
};

export const cancelIdleStop = async (
  db: Db,
  run: Pick<WorkbenchRun, "idleStopJobId">
): Promise<void> => {
  if (run.idleStopJobId) {
    await cancel(db, run.idleStopJobId);
  }
};

export const transitionToIdle = async (
  db: Db,
  run: Pick<WorkbenchRun, "id">,
  now: number
): Promise<void> => {
  const jobId = await scheduleStopIdleSandbox(
    db,
    { idleSince: now, runId: run.id },
    IDLE_STOP_DELAY_MS
  );

  await db
    .update(workbenchRuns)
    .set({
      cleanupError: null,
      idleStopJobId: jobId,
      lastTurnFinishedAt: now,
      status: "idle",
    })
    .where(eq(workbenchRuns.id, run.id));
};

export const firstTurnWithStatus = async (
  db: Db,
  runId: string,
  status: WorkbenchTurn["status"]
): Promise<WorkbenchTurn | null> => {
  const [turn] = await db
    .select()
    .from(workbenchTurns)
    .where(
      and(eq(workbenchTurns.runId, runId), eq(workbenchTurns.status, status))
    )
    .orderBy(asc(workbenchTurns.index))
    .limit(1);

  return turn ?? null;
};

export const firstQueuedTurn = async (
  db: Db,
  runId: string
): Promise<WorkbenchTurn | null> =>
  await firstTurnWithStatus(db, runId, "queued");

export const promoteNextTurn = async (
  db: Db,
  run: Pick<WorkbenchRun, "harness" | "id">,
  workflowCapabilityHash: string,
  workflowCapabilityToken: string,
  now: number
): Promise<string | null> => {
  const next = await firstQueuedTurn(db, run.id);

  if (!next || (await harnessDisabledError(db, run.harness))) {
    await transitionToIdle(db, run, now);

    return null;
  }

  await db
    .update(workbenchTurns)
    .set({
      startedAt: now,
      status: "running",
      workflowCapabilityHash,
      workflowCapabilityToken,
    })
    .where(eq(workbenchTurns.id, next.id));
  await db
    .update(workbenchRuns)
    .set({
      cleanupError: null,
      idleStopJobId: null,
      lastTurnFinishedAt: now,
      status: "running",
    })
    .where(eq(workbenchRuns.id, run.id));

  return next.id;
};

export const prepareNextTurn = async (
  db: Db,
  run: Pick<WorkbenchRun, "harness" | "id">,
  workflowCapabilityHash: string,
  workflowCapabilityToken: string,
  now: number
): Promise<string | null> => {
  const next = await firstQueuedTurn(db, run.id);

  if (!next || (await harnessDisabledError(db, run.harness))) {
    await transitionToIdle(db, run, now);

    return null;
  }

  await db
    .update(workbenchTurns)
    .set({ workflowCapabilityHash, workflowCapabilityToken })
    .where(eq(workbenchTurns.id, next.id));
  await db
    .update(workbenchRuns)
    .set({ cleanupError: null, idleStopJobId: null, status: "queued" })
    .where(eq(workbenchRuns.id, run.id));

  return next.id;
};
