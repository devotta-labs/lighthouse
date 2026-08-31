import { v } from "convex/values";

import { internalMutation, internalQuery } from "./_generated/server";

export const getRun = internalQuery({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => await ctx.db.get(args.runId),
});

export const staleIdleRuns = internalQuery({
  args: { cutoff: v.number() },
  handler: async (ctx, args) =>
    await ctx.db
      .query("workbenchRuns")
      .withIndex("by_status", (q) =>
        q.eq("status", "idle").lt("lastTurnFinishedAt", args.cutoff)
      )
      .take(20),
});

export const markStopped = internalMutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);
    if (!(run && run.status === "idle")) {
      return;
    }
    const leases = await ctx.db
      .query("codexCredentials")
      .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", args.runId))
      .collect();
    for (const lease of leases) {
      await ctx.db.patch(lease._id, { leasedByRunId: undefined });
    }
    await ctx.db.patch(args.runId, {
      idleStopScheduledId: undefined,
      sandboxState: "stopped",
    });
  },
});

export const markEnded = internalMutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);
    if (!(run && run.status === "idle")) {
      return;
    }
    const leases = await ctx.db
      .query("codexCredentials")
      .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", args.runId))
      .collect();
    for (const lease of leases) {
      await ctx.db.patch(lease._id, { leasedByRunId: undefined });
    }
    await ctx.db.patch(args.runId, {
      idleStopScheduledId: undefined,
      lastTurnFinishedAt: Date.now(),
      sandboxState: "stopped",
      status: "ended",
    });
  },
});
