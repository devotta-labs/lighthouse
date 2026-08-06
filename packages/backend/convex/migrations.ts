import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { runStatus } from "./schema";

const LEGACY_RUN_ERROR =
  "Run started before workflow capability tokens existed and can no longer report progress.";

const BATCH_SIZE = 50;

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
