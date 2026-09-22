import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import { runStatus } from "./schema";

const LEGACY_RUN_ERROR =
  "Run started before workflow capability tokens existed and can no longer report progress.";

const BATCH_SIZE = 50;

export const removeWorkbenchRunVersion = internalMutation({
  args: {
    cursor: v.optional(v.union(v.string(), v.null())),
    removed: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    let removed = args.removed ?? 0;

    const page = await ctx.db
      .query("workbenchRuns")
      .paginate({ cursor: args.cursor ?? null, numItems: BATCH_SIZE });

    for (const run of page.page) {
      if (run.version === undefined) {
        continue;
      }

      await ctx.db.patch(run._id, { version: undefined });
      removed += 1;
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.migrations.removeWorkbenchRunVersion,
        { cursor: page.continueCursor, removed }
      );

      return { done: false, removed };
    }

    return { done: true, removed };
  },
});

export const verifyWorkbenchRunVersionRemoved = internalQuery({
  args: {},
  handler: async (ctx) => {
    const remaining = await ctx.db
      .query("workbenchRuns")
      .filter((query) => query.neq(query.field("version"), undefined))
      .take(1);

    return {
      complete: remaining.length === 0,
      sampleRemaining: remaining.map((run) => run._id),
    };
  },
});

export const wipeRunsForVerifierPipeline = internalMutation({
  args: {},
  handler: async (ctx) => {
    const runs = await ctx.db.query("triageRuns").take(BATCH_SIZE);

    for (const run of runs) {
      const artifacts = await ctx.db
        .query("artifacts")
        .withIndex("by_runId", (q) => q.eq("runId", run._id))
        .collect();

      for (const artifact of artifacts) {
        await ctx.storage.delete(artifact.storageId);
        await ctx.db.delete(artifact._id);
      }

      const feedback = await ctx.db
        .query("harnessFeedback")
        .withIndex("by_runId", (q) => q.eq("runId", run._id))
        .collect();

      for (const row of feedback) {
        await ctx.db.delete(row._id);
      }

      const leases = await ctx.db
        .query("codexCredentials")
        .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", run._id))
        .collect();

      for (const lease of leases) {
        await ctx.db.patch(lease._id, { leasedByRunId: undefined });
      }

      await ctx.db.delete(run._id);
    }

    if (runs.length === BATCH_SIZE) {
      await ctx.scheduler.runAfter(
        0,
        internal.migrations.wipeRunsForVerifierPipeline,
        {}
      );

      return { done: false };
    }

    const tickets = await ctx.db.query("tickets").collect();

    for (const ticket of tickets) {
      await ctx.db.patch(ticket._id, {
        latestHarness: undefined,
        latestRunId: undefined,
        status: "open",
        statusChangedAt: Date.now(),
        statusSource: "agent",
      });
    }

    return { done: true };
  },
});

export const failRunsWithoutCapability = internalMutation({
  args: {
    cursor: v.optional(v.union(v.string(), v.null())),
    reconciled: v.optional(v.number()),
    status: v.optional(runStatus),
  },
  handler: async (ctx, args) => {
    const status = args.status ?? "queued";
    let reconciled = args.reconciled ?? 0;

    const page = await ctx.db
      .query("triageRuns")
      .withIndex("by_status", (q) => q.eq("status", status))
      .paginate({ cursor: args.cursor ?? null, numItems: BATCH_SIZE });

    for (const run of page.page) {
      if (run.workflowCapabilityHash) {
        continue;
      }

      await ctx.db.patch(run._id, {
        error: LEGACY_RUN_ERROR,
        finishedAt: Date.now(),
        status: "failed",
      });

      const ticket = await ctx.db.get(run.ticketId);

      if (
        ticket &&
        ticket.latestRunId === run._id &&
        ticket.statusSource !== "human"
      ) {
        await ctx.db.patch(run.ticketId, {
          status: "failed",
          statusChangedAt: Date.now(),
          statusSource: "agent",
        });
      }

      reconciled += 1;
    }

    if (!page.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.migrations.failRunsWithoutCapability,
        { cursor: page.continueCursor, reconciled, status }
      );

      return { done: false, reconciled };
    }

    if (status === "queued") {
      await ctx.scheduler.runAfter(
        0,
        internal.migrations.failRunsWithoutCapability,
        { reconciled, status: "running" }
      );

      return { done: false, reconciled };
    }

    return { done: true, reconciled };
  },
});

// Each existence check reads one whole transcript message, which can be close
// to TRANSCRIPT_MESSAGE_BYTES; bail out with this much read budget left so the
// mutation commits instead of rolling back the batch.
const TRANSCRIPT_READ_RESERVE_BYTES = 4 * 1024 * 1024;

// Bound the turn page itself so a fresh invocation always has budget left for
// message reads; a page that filled the budget would retry the same cursor
// forever.
const TURN_PAGE_READ_BUDGET_BYTES = 4 * 1024 * 1024;

export const backfillWorkbenchTurnHasTranscript = internalMutation({
  args: {
    backfilled: v.optional(v.number()),
    cursor: v.optional(v.union(v.string(), v.null())),
  },
  handler: async (ctx, args) => {
    let backfilled = args.backfilled ?? 0;

    const page = await ctx.db.query("workbenchTurns").paginate({
      cursor: args.cursor ?? null,
      maximumBytesRead: TURN_PAGE_READ_BUDGET_BYTES,
      numItems: BATCH_SIZE,
    });

    let deferred = false;

    for (const turn of page.page) {
      if (turn.hasTranscript !== undefined) {
        continue;
      }

      const metrics = await ctx.meta.getTransactionMetrics();

      if (metrics.bytesRead.remaining < TRANSCRIPT_READ_RESERVE_BYTES) {
        deferred = true;
        break;
      }

      const transcriptMessage = await ctx.db
        .query("workbenchMessages")
        .withIndex("by_turnId", (q) => q.eq("turnId", turn._id))
        .first();

      await ctx.db.patch(turn._id, {
        hasTranscript: transcriptMessage !== null,
      });
      backfilled += 1;
    }

    if (deferred || !page.isDone) {
      await ctx.scheduler.runAfter(
        0,
        internal.migrations.backfillWorkbenchTurnHasTranscript,
        // On deferral the same page is retried; already-patched turns are
        // skipped so the remaining ones keep making progress.
        {
          backfilled,
          cursor: deferred ? (args.cursor ?? null) : page.continueCursor,
        }
      );

      return { backfilled, done: false };
    }

    return { backfilled, done: true };
  },
});

export const verifyWorkbenchTurnHasTranscript = internalQuery({
  args: {},
  handler: async (ctx) => {
    const remaining = await ctx.db
      .query("workbenchTurns")
      .filter((query) => query.eq(query.field("hasTranscript"), undefined))
      .take(1);

    return {
      complete: remaining.length === 0,
      sampleRemaining: remaining.map((turn) => turn._id),
    };
  },
});
