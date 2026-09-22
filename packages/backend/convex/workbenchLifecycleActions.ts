"use node";

import { APIError, Sandbox } from "@vercel/sandbox";
import { v } from "convex/values";
import { z } from "zod";

import {
  WORKBENCH_IDLE_STOP_LEASE_MS,
  WORKBENCH_SANDBOX_STOP_TIMEOUT_MS,
  workbenchSandboxName,
} from "../src/workbench";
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

const getSandbox = async (
  runId: Id<"workbenchRuns">,
  signal?: AbortSignal
): Promise<Sandbox> =>
  await Sandbox.get({
    ...getVercelAuth(),
    name: workbenchSandboxName(runId),
    resume: false,
    signal,
  });

const errorMessage = (cause: unknown): string =>
  cause instanceof Error ? cause.message : String(cause);

const sandboxErrorSchema = z.object({ error: z.object({ code: z.string() }) });

const sandboxErrorCode = (error: APIError<unknown>): string | undefined => {
  const parsed = sandboxErrorSchema.safeParse(error.json);

  return parsed.success ? parsed.data.error.code : undefined;
};

const isMissingSandboxError = (cause: unknown): boolean =>
  cause instanceof APIError &&
  (cause.response.status === 404 || cause.response.status === 410);

const isStopConvergingError = (cause: unknown): boolean =>
  isMissingSandboxError(cause) ||
  (cause instanceof APIError &&
    cause.response.status === 422 &&
    sandboxErrorCode(cause) === "sandbox_stopping");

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

interface StopIdleSandboxArgs {
  idleSince: number;
  recoverBefore?: number;
  runId: Id<"workbenchRuns">;
}

const stopIdleSandboxForRun = async (
  ctx: ActionCtx,
  args: StopIdleSandboxArgs
): Promise<void> => {
  const cleanupStartedAt: number | null = await ctx.runMutation(
    internal.workbenchLifecycle.claimIdleStop,
    args
  );

  if (cleanupStartedAt === null) {
    return;
  }

  let failureMessage: string | undefined;

  try {
    const signal = AbortSignal.timeout(WORKBENCH_SANDBOX_STOP_TIMEOUT_MS);
    const sandbox = await getSandbox(args.runId, signal);
    await sandbox.stop({ signal });
  } catch (error) {
    if (!isStopConvergingError(error)) {
      failureMessage = errorMessage(error);
    }
  }

  await ctx.runMutation(internal.workbenchLifecycle.finishIdleStop, {
    cleanupStartedAt,
    error: failureMessage,
    idleSince: args.idleSince,
    runId: args.runId,
  });
};

export const stopIdleSandbox = internalAction({
  args: {
    idleSince: v.number(),
    recoverBefore: v.optional(v.number()),
    runId: v.id("workbenchRuns"),
  },
  handler: async (ctx, args) => await stopIdleSandboxForRun(ctx, args),
});

export const endExpiredRuns = internalAction({
  args: {},
  handler: async (ctx) => {
    await ctx.runMutation(internal.workbenchLifecycle.clearLegacySecrets, {
      cursor: null,
    });
    const expirationCutoff = Date.now() - AUTO_END_DELAY_MS;
    const stopClaimCutoff = Date.now() - WORKBENCH_IDLE_STOP_LEASE_MS;

    const [pending, stale, staleStops] = await Promise.all([
      ctx.runQuery(internal.workbenchLifecycle.pendingDeletes, {}),
      ctx.runQuery(internal.workbenchLifecycle.staleIdleRuns, {
        cutoff: expirationCutoff,
      }),
      ctx.runQuery(internal.workbenchLifecycle.staleStopClaims, {
        cutoff: stopClaimCutoff,
      }),
    ]);

    for (const run of staleStops) {
      if (
        run.cleanupStartedAt === undefined ||
        run.lastTurnFinishedAt === undefined
      ) {
        continue;
      }

      await stopIdleSandboxForRun(ctx, {
        idleSince: run.lastTurnFinishedAt,
        recoverBefore: run.cleanupStartedAt,
        runId: run._id,
      });
    }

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
        { cutoff: expirationCutoff, runId: run._id }
      );

      if (claimed) {
        await finishDelete(ctx, run._id);
      }
    }
  },
});
