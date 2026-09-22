import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { harnessDisabledError } from "../harnessSettings";

export const IDLE_STOP_DELAY_MS = 30 * 60 * 1000;

export const TURN_LIMIT = 200;

export const nextTurnIndex = async (
  ctx: Pick<MutationCtx, "db">,
  runId: Id<"workbenchRuns">
): Promise<number> => {
  const latest = await ctx.db
    .query("workbenchTurns")
    .withIndex("by_runId", (q) => q.eq("runId", runId))
    .order("desc")
    .first();

  const index = (latest?.index ?? 0) + 1;

  if (index > TURN_LIMIT) {
    throw new Error(`A Workbench run supports at most ${TURN_LIMIT} turns`);
  }

  return index;
};

export const cancelIdleStop = async (
  ctx: Pick<MutationCtx, "scheduler">,
  run: Doc<"workbenchRuns">
): Promise<void> => {
  if (run.idleStopScheduledId) {
    try {
      await ctx.scheduler.cancel(run.idleStopScheduledId);
    } catch {
      // Cleanup is best effort; the caller handles the primary failure.
    }
  }
};

export const transitionToIdle = async (
  ctx: MutationCtx,
  run: Doc<"workbenchRuns">,
  now: number
): Promise<void> => {
  const scheduledId = await ctx.scheduler.runAfter(
    IDLE_STOP_DELAY_MS,
    internal.workbenchLifecycleActions.stopIdleSandbox,
    { idleSince: now, runId: run._id }
  );

  await ctx.db.patch(run._id, {
    cleanupError: undefined,
    codexAuthJson: undefined,
    externalSandboxName: undefined,
    idleStopScheduledId: scheduledId,
    lastTurnFinishedAt: now,
    sandboxState: undefined,
    status: "idle",
    workflowCapabilityHash: undefined,
  });
};

export const firstQueuedTurn = async (
  ctx: Pick<MutationCtx, "db">,
  runId: Id<"workbenchRuns">
): Promise<Doc<"workbenchTurns"> | null> =>
  await ctx.db
    .query("workbenchTurns")
    .withIndex("by_runId_and_status_and_index", (q) =>
      q.eq("runId", runId).eq("status", "queued")
    )
    .order("asc")
    .first();

export const promoteNextTurn = async (
  ctx: MutationCtx,
  run: Doc<"workbenchRuns">,
  workflowCapabilityHash: string,
  workflowCapabilityToken: string,
  now: number
): Promise<Id<"workbenchTurns"> | null> => {
  const next = await firstQueuedTurn(ctx, run._id);

  if (!next || (await harnessDisabledError(ctx, run.harness))) {
    await transitionToIdle(ctx, run, now);

    return null;
  }

  await ctx.db.patch(next._id, {
    startedAt: now,
    status: "running",
    workflowCapabilityHash,
    workflowCapabilityToken,
  });
  await ctx.db.patch(run._id, {
    cleanupError: undefined,
    codexAuthJson: undefined,
    externalSandboxName: undefined,
    idleStopScheduledId: undefined,
    lastTurnFinishedAt: now,
    sandboxState: undefined,
    status: "running",
    workflowCapabilityHash: undefined,
  });

  return next._id;
};

export const prepareNextTurn = async (
  ctx: MutationCtx,
  run: Doc<"workbenchRuns">,
  workflowCapabilityHash: string,
  workflowCapabilityToken: string,
  now: number
): Promise<Id<"workbenchTurns"> | null> => {
  const next = await firstQueuedTurn(ctx, run._id);

  if (!next || (await harnessDisabledError(ctx, run.harness))) {
    await transitionToIdle(ctx, run, now);

    return null;
  }

  await ctx.db.patch(next._id, {
    workflowCapabilityHash,
    workflowCapabilityToken,
  });
  await ctx.db.patch(run._id, {
    cleanupError: undefined,
    idleStopScheduledId: undefined,
    status: "queued",
  });

  return next._id;
};
