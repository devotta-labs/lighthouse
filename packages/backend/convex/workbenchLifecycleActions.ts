"use node";

import { Sandbox } from "@vercel/sandbox";
import { v } from "convex/values";

import { workbenchSandboxName } from "../src/workbench";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { internalAction } from "./_generated/server";

const AUTO_END_DELAY_MS = 7 * 24 * 60 * 60 * 1000;

const getVercelAuth = () => {
  const projectId = process.env.VERCEL_PROJECT_ID;
  const teamId = process.env.VERCEL_TEAM_ID;
  const token = process.env.VERCEL_TOKEN;
  if (!(projectId && teamId && token)) {
    throw new Error("Vercel Sandbox credentials are not configured");
  }
  return { projectId, teamId, token };
};

const getSandbox = async (runId: Id<"workbenchRuns">): Promise<Sandbox> =>
  await Sandbox.get({
    ...getVercelAuth(),
    name: workbenchSandboxName(runId),
  });

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const isMissingSandboxError = (error: unknown): boolean => {
  const message = errorMessage(error).toLowerCase();
  return message.includes("404") || message.includes("not found");
};

const deleteSandbox = async (runId: Id<"workbenchRuns">): Promise<void> => {
  try {
    const sandbox = await getSandbox(runId);
    await sandbox.delete();
  } catch (error) {
    if (!isMissingSandboxError(error)) {
      throw error;
    }
  }
};

const finishDelete = async (
  ctx: ActionCtx,
  runId: Id<"workbenchRuns">
): Promise<void> => {
  try {
    await deleteSandbox(runId);
    await ctx.runMutation(internal.workbenchLifecycle.finishDelete, { runId });
  } catch (error) {
    await ctx.runMutation(internal.workbenchLifecycle.finishDelete, {
      error: errorMessage(error),
      runId,
    });
  }
};

export const stopIdleSandbox = internalAction({
  args: { idleSince: v.number(), runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const claimed = await ctx.runMutation(
      internal.workbenchLifecycle.claimIdleStop,
      args
    );
    if (!claimed) {
      return;
    }
    let error: string | undefined;
    try {
      const sandbox = await getSandbox(args.runId);
      await sandbox.stop();
    } catch (cause) {
      if (!isMissingSandboxError(cause)) {
        error = errorMessage(cause);
      }
    }
    await ctx.runMutation(internal.workbenchLifecycle.finishIdleStop, {
      ...(error ? { error } : {}),
      ...args,
    });
  },
});

export const endExpiredRuns = internalAction({
  args: {},
  handler: async (ctx) => {
    await ctx.runMutation(internal.workbenchLifecycle.clearLegacySecrets, {
      cursor: null,
    });
    const cutoff = Date.now() - AUTO_END_DELAY_MS;
    const [pending, stale] = await Promise.all([
      ctx.runQuery(internal.workbenchLifecycle.pendingDeletes, {}),
      ctx.runQuery(internal.workbenchLifecycle.staleIdleRuns, { cutoff }),
    ]);
    const pendingIds = new Set(pending.map((run) => run._id));
    for (const run of pending) {
      await finishDelete(ctx, run._id);
    }
    for (const run of stale) {
      if (pendingIds.has(run._id)) {
        continue;
      }
      const claimed = await ctx.runMutation(
        internal.workbenchLifecycle.claimExpiredRun,
        { cutoff, runId: run._id }
      );
      if (claimed) {
        await finishDelete(ctx, run._id);
      }
    }
  },
});
