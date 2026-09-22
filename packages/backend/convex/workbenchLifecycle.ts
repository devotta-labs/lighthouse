import { v } from "convex/values";

import { WORKBENCH_IDLE_STOP_LEASE_MS } from "../src/workbench";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { internalMutation, internalQuery } from "./_generated/server";

const CLEANUP_RETRY_DELAY_MS = 5 * 60 * 1000;

const CLEANUP_BATCH_SIZE = 20;

const LEGACY_SECRET_BATCH_SIZE = 50;

const ABANDONED_UPLOAD_RETENTION_MS = 24 * 60 * 60 * 1000;

const UPLOAD_CLEANUP_BATCH_SIZE = 20;

const releaseCredential = async (
  ctx: Pick<MutationCtx, "db">,
  runId: Id<"workbenchRuns">
): Promise<void> => {
  const lease = await ctx.db
    .query("codexCredentials")
    .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", runId))
    .first();

  if (lease) {
    await ctx.db.patch(lease._id, { leasedByRunId: undefined });
  }
};

export const claimIdleStop = internalMutation({
  args: {
    idleSince: v.number(),
    recoverBefore: v.optional(v.number()),
    runId: v.id("workbenchRuns"),
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);

    const canRecover = Boolean(
      run?.cleanupKind === "stop" &&
      run.cleanupStartedAt !== undefined &&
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
      ...(run.sharedInstances ?? []).map((instance) => instance.expiresAt)
    );

    if (sharedUntil > Date.now()) {
      const deferredId = await ctx.scheduler.runAfter(
        sharedUntil - Date.now(),
        internal.workbenchLifecycleActions.stopIdleSandbox,
        { idleSince: args.idleSince, runId: args.runId }
      );

      await ctx.db.patch(args.runId, { idleStopScheduledId: deferredId });

      return null;
    }

    const cleanupStartedAt = Date.now();

    const watchdogId = await ctx.scheduler.runAfter(
      WORKBENCH_IDLE_STOP_LEASE_MS,
      internal.workbenchLifecycleActions.stopIdleSandbox,
      {
        idleSince: args.idleSince,
        recoverBefore: cleanupStartedAt,
        runId: args.runId,
      }
    );

    await ctx.db.patch(args.runId, {
      cleanupError: undefined,
      cleanupKind: "stop",
      cleanupStartedAt,
      idleStopScheduledId: watchdogId,
    });

    return cleanupStartedAt;
  },
});

export const finishIdleStop = internalMutation({
  args: {
    cleanupStartedAt: v.number(),
    error: v.optional(v.string()),
    idleSince: v.number(),
    runId: v.id("workbenchRuns"),
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);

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

    if (run.idleStopScheduledId) {
      try {
        await ctx.scheduler.cancel(run.idleStopScheduledId);
      } catch {
        // Cleanup is best effort; the caller handles the primary failure.
      }
    }

    const queued = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId_and_status_and_index", (q) =>
        q.eq("runId", args.runId).eq("status", "queued")
      )
      .first();

    let retryId: Id<"_scheduled_functions"> | undefined;

    if (args.error && !queued) {
      retryId = await ctx.scheduler.runAfter(
        CLEANUP_RETRY_DELAY_MS,
        internal.workbenchLifecycleActions.stopIdleSandbox,
        { idleSince: args.idleSince, runId: args.runId }
      );
    }

    if (!(args.error || queued)) {
      await releaseCredential(ctx, args.runId);
    }

    const patch: Partial<Doc<"workbenchRuns">> = {
      cleanupError: args.error?.slice(0, 4000),
      cleanupKind: undefined,
      cleanupStartedAt: undefined,
      idleStopScheduledId: retryId,
    };

    if (queued) {
      patch.status = "queued";
    }

    await ctx.db.patch(args.runId, patch);
  },
});

export const staleIdleRuns = internalQuery({
  args: { cutoff: v.number() },
  handler: async (ctx, args) => {
    const candidates = await ctx.db
      .query("workbenchRuns")
      .withIndex("by_status", (q) =>
        q.eq("status", "idle").lt("lastTurnFinishedAt", args.cutoff)
      )
      .take(CLEANUP_BATCH_SIZE * 2);

    return candidates
      .filter((candidate) => !candidate.cleanupKind)
      .slice(0, CLEANUP_BATCH_SIZE);
  },
});

export const staleStopClaims = internalQuery({
  args: { cutoff: v.number() },
  handler: async (ctx, args) =>
    await ctx.db
      .query("workbenchRuns")
      .withIndex("by_cleanupKind", (q) =>
        q.eq("cleanupKind", "stop").lt("cleanupStartedAt", args.cutoff)
      )
      .take(CLEANUP_BATCH_SIZE),
});

export const pendingDeletes = internalQuery({
  args: {},
  handler: async (ctx) =>
    await ctx.db
      .query("workbenchRuns")
      .withIndex("by_cleanupKind", (q) => q.eq("cleanupKind", "delete"))
      .take(CLEANUP_BATCH_SIZE),
});

export const claimExpiredRun = internalMutation({
  args: { cutoff: v.number(), runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);

    if (
      !(
        run &&
        run.status === "idle" &&
        run.lastTurnFinishedAt !== undefined &&
        run.lastTurnFinishedAt < args.cutoff &&
        !run.cleanupKind
      )
    ) {
      return false;
    }

    if (run.idleStopScheduledId) {
      try {
        await ctx.scheduler.cancel(run.idleStopScheduledId);
      } catch {
        // Cleanup is best effort; the caller handles the primary failure.
      }
    }

    await ctx.db.patch(args.runId, {
      cleanupError: undefined,
      cleanupKind: "delete",
      cleanupStartedAt: Date.now(),
      codexAuthJson: undefined,
      externalSandboxName: undefined,
      idleStopScheduledId: undefined,
      sandboxState: undefined,
      status: "ended",
      workflowCapabilityHash: undefined,
    });

    return true;
  },
});

export const finishDelete = internalMutation({
  args: { error: v.optional(v.string()), runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);

    if (run?.cleanupKind !== "delete") {
      return;
    }

    if (!args.error) {
      await releaseCredential(ctx, args.runId);
    }

    await ctx.db.patch(
      args.runId,
      args.error
        ? {
            cleanupError: args.error.slice(0, 4000),
            cleanupStartedAt: Date.now(),
          }
        : {
            cleanupError: undefined,
            cleanupKind: undefined,
            cleanupStartedAt: undefined,
          }
    );
  },
});

export const clearLegacySecrets = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, args): Promise<null> => {
    const page = await ctx.db.query("workbenchRuns").paginate({
      cursor: args.cursor,
      numItems: LEGACY_SECRET_BATCH_SIZE,
    });

    for (const run of page.page) {
      if (
        run.codexAuthJson !== undefined ||
        run.externalSandboxName !== undefined ||
        run.sandboxState !== undefined ||
        run.workflowCapabilityHash !== undefined
      ) {
        await ctx.db.patch(run._id, {
          codexAuthJson: undefined,
          externalSandboxName: undefined,
          sandboxState: undefined,
          workflowCapabilityHash: undefined,
        });
      }
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.workbenchLifecycle.clearLegacySecrets,
        { cursor: page.continueCursor }
      );
    }

    return null;
  },
});

const abandonedUploadStatus = v.union(v.literal("pending"), v.literal("ready"));

export const cleanupAbandonedUploads = internalMutation({
  args: { status: abandonedUploadStatus },
  handler: async (ctx, args): Promise<null> => {
    const cutoff = Date.now() - ABANDONED_UPLOAD_RETENTION_MS;

    const uploads = await ctx.db
      .query("workbenchUploads")
      .withIndex("by_status_and_createdAt", (q) =>
        q.eq("status", args.status).lt("createdAt", cutoff)
      )
      .take(UPLOAD_CLEANUP_BATCH_SIZE);

    for (const upload of uploads) {
      if (upload.storageId) {
        await ctx.storage.delete(upload.storageId);
      }

      await ctx.db.delete(upload._id);
    }

    const nextStatus = (() => {
      if (uploads.length === UPLOAD_CLEANUP_BATCH_SIZE) {
        return args.status;
      }

      if (args.status === "pending") {
        return "ready";
      }

      return null;
    })();

    if (nextStatus) {
      await ctx.scheduler.runAfter(
        0,
        internal.workbenchLifecycle.cleanupAbandonedUploads,
        { status: nextStatus }
      );
    }

    return null;
  },
});
