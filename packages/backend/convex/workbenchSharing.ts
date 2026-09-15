import { v } from "convex/values";

import { internalMutation, internalQuery } from "./_generated/server";
import { requireWorkbenchTurnCapability } from "./authHelpers";

export const authorizeShare = internalQuery({
  args: {
    turnId: v.id("workbenchTurns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const turn = await requireWorkbenchTurnCapability(
      ctx,
      args.turnId,
      args.workflowToken
    );
    const run = await ctx.db.get(turn.runId);
    if (!run) {
      throw new Error("Run not found");
    }
    if (run.status === "ended" || run.status === "failed") {
      throw new Error("The run's sandbox no longer exists");
    }
    return { runId: run._id };
  },
});

export const recordSharedInstance = internalMutation({
  args: {
    expiresAt: v.number(),
    port: v.number(),
    runId: v.id("workbenchRuns"),
    url: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);
    if (
      !run ||
      run.status === "ended" ||
      run.status === "failed" ||
      run.cleanupKind
    ) {
      throw new Error("The run's sandbox no longer exists");
    }
    const retained = (run.sharedInstances ?? []).filter(
      (instance) => instance.port !== args.port
    );
    await ctx.db.patch(args.runId, {
      sharedInstances: [
        ...retained,
        {
          expiresAt: args.expiresAt,
          port: args.port,
          sharedAt: Date.now(),
          url: args.url,
        },
      ],
    });
  },
});

export const removeSharedInstance = internalMutation({
  args: {
    port: v.number(),
    runId: v.id("workbenchRuns"),
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);
    if (!run) {
      return;
    }
    await ctx.db.patch(args.runId, {
      sharedInstances: (run.sharedInstances ?? []).filter(
        (instance) => instance.port !== args.port
      ),
    });
  },
});
