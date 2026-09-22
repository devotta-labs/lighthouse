import { APIError } from "@vercel/sandbox";
import { and, asc, eq, inArray, isNull, lt } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "../../db/client";
import { withTransaction } from "../../db/client";
import {
  codexCredentials,
  workbenchRuns,
  workbenchUploads,
} from "../../db/schema";
import { cancel } from "../../scheduler";
import { deleteFiles } from "../../storage";
import {
  WORKBENCH_IDLE_STOP_LEASE_MS,
  WORKBENCH_SANDBOX_STOP_TIMEOUT_MS,
} from "../../workbench";
import { registerJob } from "../jobs";
import {
  errorMessage,
  getWorkbenchSandbox,
  isMissingSandboxError,
} from "./sandbox";
import type { StopIdleSandboxArgs } from "./turn-state";
import {
  firstQueuedTurn,
  scheduleStopIdleSandbox,
  STOP_IDLE_SANDBOX_JOB,
} from "./turn-state";

const CLEANUP_RETRY_DELAY_MS = 5 * 60 * 1000;

const CLEANUP_BATCH_SIZE = 20;

const ABANDONED_UPLOAD_RETENTION_MS = 24 * 60 * 60 * 1000;

const UPLOAD_CLEANUP_BATCH_SIZE = 20;

const AUTO_END_DELAY_MS = 7 * 24 * 60 * 60 * 1000;

const ERROR_CHARACTERS = 4000;

const HTTP_UNPROCESSABLE = 422;

type AbandonedUploadStatus = "pending" | "ready";

const stopIdleSandboxArgsSchema = z.object({
  idleSince: z.number(),
  recoverBefore: z.number().optional(),
  runId: z.string(),
});

const sandboxErrorSchema = z.object({ error: z.object({ code: z.string() }) });

const sandboxErrorCode = (error: APIError<unknown>): string | undefined => {
  const parsed = sandboxErrorSchema.safeParse(error.json);

  return parsed.success ? parsed.data.error.code : undefined;
};

const isStopConvergingError = (cause: unknown): boolean =>
  isMissingSandboxError(cause) ||
  (cause instanceof APIError &&
    cause.response.status === HTTP_UNPROCESSABLE &&
    sandboxErrorCode(cause) === "sandbox_stopping");

const getRun = async (db: Db, runId: string) => {
  const [run] = await db
    .select()
    .from(workbenchRuns)
    .where(eq(workbenchRuns.id, runId))
    .limit(1);

  return run ?? null;
};

export const releaseCredential = async (db: Db, runId: string) => {
  await db
    .update(codexCredentials)
    .set({ leasedByRunId: null })
    .where(eq(codexCredentials.leasedByRunId, runId));
};

export const claimIdleStop = async (
  db: Db,
  args: StopIdleSandboxArgs
): Promise<number | null> => {
  const run = await getRun(db, args.runId);

  const canRecover = Boolean(
    run?.cleanupKind === "stop" &&
    run.cleanupStartedAt !== null &&
    args.recoverBefore !== undefined &&
    run.cleanupStartedAt <= args.recoverBefore
  );

  if (
    !(
      run &&
      run.status === "idle" &&
      run.lastTurnFinishedAt === args.idleSince &&
      (!run.cleanupKind || canRecover)
    )
  ) {
    return null;
  }

  const sharedUntil = Math.max(
    0,
    ...run.sharedInstances.map((instance) => instance.expiresAt)
  );

  if (sharedUntil > Date.now()) {
    const deferredId = await scheduleStopIdleSandbox(
      db,
      { idleSince: args.idleSince, runId: args.runId },
      sharedUntil - Date.now()
    );

    await db
      .update(workbenchRuns)
      .set({ idleStopJobId: deferredId })
      .where(eq(workbenchRuns.id, args.runId));

    return null;
  }

  const cleanupStartedAt = Date.now();

  const watchdogId = await scheduleStopIdleSandbox(
    db,
    {
      idleSince: args.idleSince,
      recoverBefore: cleanupStartedAt,
      runId: args.runId,
    },
    WORKBENCH_IDLE_STOP_LEASE_MS
  );

  await db
    .update(workbenchRuns)
    .set({
      cleanupError: null,
      cleanupKind: "stop",
      cleanupStartedAt,
      idleStopJobId: watchdogId,
    })
    .where(eq(workbenchRuns.id, args.runId));

  return cleanupStartedAt;
};

export const finishIdleStop = async (
  db: Db,
  args: {
    cleanupStartedAt: number;
    error?: string;
    idleSince: number;
    runId: string;
  }
): Promise<void> => {
  const run = await getRun(db, args.runId);

  if (
    !(
      run &&
      run.cleanupKind === "stop" &&
      run.cleanupStartedAt === args.cleanupStartedAt &&
      run.lastTurnFinishedAt === args.idleSince
    )
  ) {
    return;
  }

  if (run.idleStopJobId) {
    await cancel(db, run.idleStopJobId);
  }

  const queued = await firstQueuedTurn(db, args.runId);

  let retryId: string | null = null;

  if (args.error && !queued) {
    retryId = await scheduleStopIdleSandbox(
      db,
      { idleSince: args.idleSince, runId: args.runId },
      CLEANUP_RETRY_DELAY_MS
    );
  }

  if (!(args.error || queued)) {
    await releaseCredential(db, args.runId);
  }

  const patch: Partial<typeof workbenchRuns.$inferInsert> = {
    cleanupError: args.error?.slice(0, ERROR_CHARACTERS) ?? null,
    cleanupKind: null,
    cleanupStartedAt: null,
    idleStopJobId: retryId,
  };

  if (queued) {
    patch.status = "queued";
  }

  await db
    .update(workbenchRuns)
    .set(patch)
    .where(eq(workbenchRuns.id, args.runId));
};

export const staleIdleRuns = async (db: Db, cutoff: number) =>
  await db
    .select()
    .from(workbenchRuns)
    .where(
      and(
        eq(workbenchRuns.status, "idle"),
        lt(workbenchRuns.lastTurnFinishedAt, cutoff),
        isNull(workbenchRuns.cleanupKind)
      )
    )
    .orderBy(asc(workbenchRuns.lastTurnFinishedAt))
    .limit(CLEANUP_BATCH_SIZE);

export const staleStopClaims = async (db: Db, cutoff: number) =>
  await db
    .select()
    .from(workbenchRuns)
    .where(
      and(
        eq(workbenchRuns.cleanupKind, "stop"),
        lt(workbenchRuns.cleanupStartedAt, cutoff)
      )
    )
    .orderBy(asc(workbenchRuns.cleanupStartedAt))
    .limit(CLEANUP_BATCH_SIZE);

export const pendingDeletes = async (db: Db) =>
  await db
    .select()
    .from(workbenchRuns)
    .where(eq(workbenchRuns.cleanupKind, "delete"))
    .orderBy(asc(workbenchRuns.cleanupStartedAt))
    .limit(CLEANUP_BATCH_SIZE);

export const claimExpiredRun = async (
  db: Db,
  args: { cutoff: number; runId: string }
): Promise<boolean> => {
  const run = await getRun(db, args.runId);

  if (
    !(
      run &&
      run.status === "idle" &&
      run.lastTurnFinishedAt !== null &&
      run.lastTurnFinishedAt < args.cutoff &&
      !run.cleanupKind
    )
  ) {
    return false;
  }

  if (run.idleStopJobId) {
    await cancel(db, run.idleStopJobId);
  }

  await db
    .update(workbenchRuns)
    .set({
      cleanupError: null,
      cleanupKind: "delete",
      cleanupStartedAt: Date.now(),
      idleStopJobId: null,
      status: "ended",
    })
    .where(eq(workbenchRuns.id, args.runId));

  return true;
};

export const finishDelete = async (
  db: Db,
  args: { error?: string; runId: string }
): Promise<void> => {
  const run = await getRun(db, args.runId);

  if (run?.cleanupKind !== "delete") {
    return;
  }

  if (!args.error) {
    await releaseCredential(db, args.runId);
  }

  await db
    .update(workbenchRuns)
    .set(
      args.error
        ? {
            cleanupError: args.error.slice(0, ERROR_CHARACTERS),
            cleanupStartedAt: Date.now(),
          }
        : {
            cleanupError: null,
            cleanupKind: null,
            cleanupStartedAt: null,
          }
    )
    .where(eq(workbenchRuns.id, args.runId));
};

const deleteSandbox = async (runId: string): Promise<void> => {
  try {
    const sandbox = await getWorkbenchSandbox(runId);
    await sandbox.delete();
  } catch (error) {
    if (!isMissingSandboxError(error)) {
      throw error;
    }
  }
};

const deleteSandboxAndFinish = async (db: Db, runId: string): Promise<void> => {
  try {
    await deleteSandbox(runId);
    await withTransaction(db, async (tx) => await finishDelete(tx, { runId }));
  } catch (error) {
    await withTransaction(
      db,
      async (tx) =>
        await finishDelete(tx, { error: errorMessage(error), runId })
    );
  }
};

export const stopIdleSandboxForRun = async (
  db: Db,
  args: StopIdleSandboxArgs
): Promise<void> => {
  const cleanupStartedAt = await withTransaction(
    db,
    async (tx) => await claimIdleStop(tx, args)
  );

  if (cleanupStartedAt === null) {
    return;
  }

  let failureMessage: string | undefined;

  try {
    const signal = AbortSignal.timeout(WORKBENCH_SANDBOX_STOP_TIMEOUT_MS);
    const sandbox = await getWorkbenchSandbox(args.runId, signal);
    await sandbox.stop({ signal });
  } catch (error) {
    if (!isStopConvergingError(error)) {
      failureMessage = errorMessage(error);
    }
  }

  await withTransaction(
    db,
    async (tx) =>
      await finishIdleStop(tx, {
        cleanupStartedAt,
        error: failureMessage,
        idleSince: args.idleSince,
        runId: args.runId,
      })
  );
};

registerJob(STOP_IDLE_SANDBOX_JOB, async (db, args) => {
  await stopIdleSandboxForRun(db, stopIdleSandboxArgsSchema.parse(args));
});

export const endExpiredRuns = async (db: Db): Promise<void> => {
  const expirationCutoff = Date.now() - AUTO_END_DELAY_MS;
  const stopClaimCutoff = Date.now() - WORKBENCH_IDLE_STOP_LEASE_MS;

  const [pending, stale, staleStops] = await Promise.all([
    pendingDeletes(db),
    staleIdleRuns(db, expirationCutoff),
    staleStopClaims(db, stopClaimCutoff),
  ]);

  for (const run of staleStops) {
    if (run.cleanupStartedAt === null || run.lastTurnFinishedAt === null) {
      continue;
    }

    await stopIdleSandboxForRun(db, {
      idleSince: run.lastTurnFinishedAt,
      recoverBefore: run.cleanupStartedAt,
      runId: run.id,
    });
  }

  const pendingIds = new Set(pending.map((run) => run.id));

  for (const run of pending) {
    await deleteSandboxAndFinish(db, run.id);
  }

  for (const run of stale) {
    if (pendingIds.has(run.id)) {
      continue;
    }

    const claimed = await withTransaction(
      db,
      async (tx) =>
        await claimExpiredRun(tx, { cutoff: expirationCutoff, runId: run.id })
    );

    if (claimed) {
      await deleteSandboxAndFinish(db, run.id);
    }
  }
};

const cleanupUploadBatch = async (
  db: Db,
  status: AbandonedUploadStatus
): Promise<number> =>
  await withTransaction(db, async (tx) => {
    const cutoff = Date.now() - ABANDONED_UPLOAD_RETENTION_MS;

    const uploads = await tx
      .select({
        id: workbenchUploads.id,
        storageId: workbenchUploads.storageId,
      })
      .from(workbenchUploads)
      .where(
        and(
          eq(workbenchUploads.status, status),
          lt(workbenchUploads.createdAt, cutoff)
        )
      )
      .orderBy(asc(workbenchUploads.createdAt))
      .limit(UPLOAD_CLEANUP_BATCH_SIZE);

    await deleteFiles(
      tx,
      uploads.flatMap((upload) => (upload.storageId ? [upload.storageId] : []))
    );

    if (uploads.length > 0) {
      await tx.delete(workbenchUploads).where(
        inArray(
          workbenchUploads.id,
          uploads.map((upload) => upload.id)
        )
      );
    }

    return uploads.length;
  });

export const cleanupAbandonedUploads = async (
  db: Db,
  status: AbandonedUploadStatus = "pending"
): Promise<void> => {
  const statuses: AbandonedUploadStatus[] =
    status === "pending" ? ["pending", "ready"] : ["ready"];

  for (const current of statuses) {
    let deleted = UPLOAD_CLEANUP_BATCH_SIZE;

    while (deleted === UPLOAD_CLEANUP_BATCH_SIZE) {
      deleted = await cleanupUploadBatch(db, current);
    }
  }
};
