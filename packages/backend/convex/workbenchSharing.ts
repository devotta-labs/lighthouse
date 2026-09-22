import { v } from "convex/values";

import { WORKBENCH_MAX_SHARED_PORTS } from "../src/workbench";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import { requireWorkbenchTurnCapability } from "./authHelpers";
import { IDLE_STOP_DELAY_MS } from "./workbench/turnState";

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

    if (turn.status !== "running") {
      throw new Error("This turn is no longer active");
    }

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

export const shareRecordExpiresAt = internalQuery({
  args: {
    port: v.number(),
    runId: v.id("workbenchRuns"),
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);

    return (
      run?.sharedInstances?.find((instance) => instance.port === args.port)
        ?.expiresAt ?? null
    );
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

    const liveShares = retained.filter(
      (instance) => instance.expiresAt > Date.now()
    );

    if (liveShares.length >= WORKBENCH_MAX_SHARED_PORTS) {
      throw new Error(
        `A run can share at most ${WORKBENCH_MAX_SHARED_PORTS} ports at once`
      );
    }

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
    await ctx.scheduler.runAfter(
      Math.max(0, args.expiresAt - Date.now()),
      internal.workbenchSharingActions.expireSharedInstance,
      { expiresAt: args.expiresAt, port: args.port, runId: args.runId }
    );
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

    const remaining = (run.sharedInstances ?? []).filter(
      (instance) => instance.port !== args.port
    );

    interface PatchContract {
      idleStopScheduledId?: Id<"_scheduled_functions">;
      sharedInstances: typeof remaining;
    }

    const patch: PatchContract = { sharedInstances: remaining };

    // If a deferred idle-stop is pending, re-arm it at the earlier of the
    // original deadline or the latest remaining share expiry.
    if (
      run.idleStopScheduledId &&
      run.status === "idle" &&
      run.lastTurnFinishedAt !== undefined
    ) {
      try {
        await ctx.scheduler.cancel(run.idleStopScheduledId);
      } catch {
        // Cleanup is best effort; the caller handles the primary failure.
      }

      const sharedUntil = Math.max(
        0,
        ...remaining.map((instance) => instance.expiresAt)
      );

      const deadline = Math.max(
        run.lastTurnFinishedAt + IDLE_STOP_DELAY_MS,
        sharedUntil
      );

      patch.idleStopScheduledId = await ctx.scheduler.runAfter(
        Math.max(0, deadline - Date.now()),
        internal.workbenchLifecycleActions.stopIdleSandbox,
        { idleSince: run.lastTurnFinishedAt, runId: args.runId }
      );
    }

    await ctx.db.patch(args.runId, patch);
  },
});

export const removeExpiredSharedInstance = internalMutation({
  args: {
    expiresAt: v.number(),
    port: v.number(),
    runId: v.id("workbenchRuns"),
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);

    const current = run?.sharedInstances?.find(
      (instance) => instance.port === args.port
    );

    if (!(run && current && current.expiresAt === args.expiresAt)) {
      return false;
    }

    await ctx.db.patch(args.runId, {
      sharedInstances: (run.sharedInstances ?? []).filter(
        (instance) => instance.port !== args.port
      ),
    });

    return true;
  },
});
