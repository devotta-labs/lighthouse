import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import {
  requireRunCapability,
  requireWorkbenchTurnCapability,
} from "./authHelpers";

export const telemetryTarget = v.union(
  v.id("triageRuns"),
  v.id("workbenchTurns")
);
export const attemptStatus = v.union(
  v.literal("started"),
  v.literal("finished"),
  v.literal("failed")
);

const authArgs = { target: telemetryTarget, workflowToken: v.string() };

export const recordAttempt = mutation({
  args: {
    ...authArgs,
    stepId: v.string(),
    attempt: v.number(),
    stage: v.string(),
    workflowRunId: v.string(),
    status: attemptStatus,
    error: v.optional(v.string()),
  },
  handler: async (ctx, { workflowToken, ...data }) => {
    const triageId = ctx.db.normalizeId("triageRuns", data.target);
    if (triageId) {
      await requireRunCapability(ctx, triageId, workflowToken);
    } else {
      const turnId = ctx.db.normalizeId("workbenchTurns", data.target);
      if (!turnId) {
        throw new Error("Invalid telemetry target");
      }
      await requireWorkbenchTurnCapability(ctx, turnId, workflowToken);
    }
    if (data.error && data.error.length > 16_000) {
      throw new Error("Diagnostic exceeds size limit");
    }
    const existing = await ctx.db
      .query("runAttempts")
      .withIndex("by_target_step_attempt", (q) =>
        q
          .eq("target", data.target)
          .eq("stepId", data.stepId)
          .eq("attempt", data.attempt)
      )
      .unique();
    if (existing) {
      // A duplicate delivery of the start message must not erase the error.
      if (data.status !== "started") {
        await ctx.db.patch(existing._id, {
          status: data.status,
          error: data.error,
          finishedAt: Date.now(),
        });
      }
      return;
    }
    await ctx.db.insert("runAttempts", {
      ...data,
      startedAt: Date.now(),
      ...(data.status === "started" ? {} : { finishedAt: Date.now() }),
    });
  },
});

export const history = query({
  args: authArgs,
  handler: async (ctx, { target, workflowToken }) => {
    const triageId = ctx.db.normalizeId("triageRuns", target);
    if (triageId) {
      await requireRunCapability(ctx, triageId, workflowToken);
    } else {
      const turnId = ctx.db.normalizeId("workbenchTurns", target);
      if (!turnId) {
        throw new Error("Invalid telemetry target");
      }
      await requireWorkbenchTurnCapability(ctx, turnId, workflowToken);
    }
    return await ctx.db
      .query("runAttempts")
      .withIndex("by_target_step_attempt", (q) => q.eq("target", target))
      .take(100);
  },
});

export const prune = internalMutation({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const rows = await ctx.db
      .query("runAttempts")
      .withIndex("by_startedAt", (q) => q.lt("startedAt", cutoff))
      .take(100);
    for (const row of rows) {
      await ctx.db.delete(row._id);
    }
    if (rows.length === 100) {
      await ctx.scheduler.runAfter(0, internal.runTelemetry.prune, {});
    }
  },
});
