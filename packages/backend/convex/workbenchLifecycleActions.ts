"use node";

import { Sandbox } from "@vercel/sandbox";
import { v } from "convex/values";

import { internal } from "./_generated/api";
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

const getSandbox = async (name: string): Promise<Sandbox> =>
  await Sandbox.get({ ...getVercelAuth(), name });

export const stopIdleSandbox = internalAction({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const run = await ctx.runQuery(internal.workbenchLifecycle.getRun, args);
    if (!(run?.status === "idle" && run.sandboxState === "running")) {
      return;
    }
    if (run.externalSandboxName) {
      const sandbox = await getSandbox(run.externalSandboxName);
      await sandbox.stop();
    }
    await ctx.runMutation(internal.workbenchLifecycle.markStopped, args);
  },
});

export const endExpiredRuns = internalAction({
  args: {},
  handler: async (ctx) => {
    const runs = await ctx.runQuery(internal.workbenchLifecycle.staleIdleRuns, {
      cutoff: Date.now() - AUTO_END_DELAY_MS,
    });
    for (const run of runs) {
      if (run.externalSandboxName) {
        const sandbox = await getSandbox(run.externalSandboxName);
        await sandbox.delete();
      }
      await ctx.runMutation(internal.workbenchLifecycle.markEnded, {
        runId: run._id,
      });
    }
  },
});
