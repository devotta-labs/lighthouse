import { v } from "convex/values";
import { DHIS2_VERSIONS } from "../src/constants";
import { components, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import {
  requireAuthenticatedUser,
  requireWorkbenchTurnCapability,
} from "./authHelpers";
import { executionHarnessProvider } from "./schema";

const IDLE_STOP_DELAY_MS = 30 * 60 * 1000;
const VERSION_KEYS = new Set<string>(
  DHIS2_VERSIONS.map((version) => version.key)
);

const versionRank = (version: string): number =>
  version === "dev"
    ? Number.POSITIVE_INFINITY
    : Number(version.replace(".", ""));

const lineForPatch = (patch: string): string =>
  patch.split(".").slice(0, 2).join(".");

interface AuthUser {
  _id: string;
  name: string;
  role?: string | null;
}

const canManageRun = (user: AuthUser, run: Doc<"workbenchRuns">): boolean =>
  user._id === run.startedByUserId || user.role === "admin";

async function memberNames(
  ctx: Parameters<typeof authComponent.getAuthUser>[0]
): Promise<Map<string, string>> {
  const result = await ctx.runQuery(components.betterAuth.adapter.findMany, {
    model: "user",
    paginationOpts: { cursor: null, numItems: 200 },
  });
  return new Map(
    (result.page as AuthUser[]).map((user) => [user._id, user.name])
  );
}

async function nextTurnIndex(
  ctx: Pick<MutationCtx, "db">,
  runId: Id<"workbenchRuns">
): Promise<number> {
  const latest = await ctx.db
    .query("workbenchTurns")
    .withIndex("by_runId", (q) => q.eq("runId", runId))
    .order("desc")
    .first();
  return (latest?.index ?? 0) + 1;
}

async function cancelIdleStop(
  ctx: {
    scheduler: { cancel: (id: Id<"_scheduled_functions">) => Promise<void> };
  },
  run: Doc<"workbenchRuns">
): Promise<void> {
  if (run.idleStopScheduledId) {
    await ctx.scheduler.cancel(run.idleStopScheduledId);
  }
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.getAuthUser(ctx);
    const [runs, names] = await Promise.all([
      ctx.db.query("workbenchRuns").order("desc").collect(),
      memberNames(ctx),
    ]);
    return {
      currentUserId: user._id,
      runs: runs.map((run) => ({
        ...run,
        canManage: canManageRun(user, run),
        startedByName: names.get(run.startedByUserId) ?? "Unknown member",
        workflowCapabilityHash: undefined,
      })),
    };
  },
});

export const get = query({
  args: { runId: v.string() },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx);
    const runId = ctx.db.normalizeId("workbenchRuns", args.runId);
    if (!runId) {
      return null;
    }
    const run = await ctx.db.get(runId);
    if (!run) {
      return null;
    }
    const [turns, artifacts, names] = await Promise.all([
      ctx.db
        .query("workbenchTurns")
        .withIndex("by_runId", (q) => q.eq("runId", runId))
        .order("asc")
        .collect(),
      ctx.db
        .query("artifacts")
        .withIndex("by_runId", (q) => q.eq("runId", runId))
        .collect(),
      memberNames(ctx),
    ]);
    return {
      artifacts: await Promise.all(
        artifacts.map(async (artifact) => ({
          ...artifact,
          url: await ctx.storage.getUrl(artifact.storageId),
        }))
      ),
      canManage: canManageRun(user, run),
      run: {
        ...run,
        startedByName: names.get(run.startedByUserId) ?? "Unknown member",
        workflowCapabilityHash: undefined,
      },
      turns: turns.map((turn) => ({
        ...turn,
        workflowCapabilityHash: undefined,
      })),
    };
  },
});

export const generateAttachmentUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const rename = mutation({
  args: {
    name: v.string(),
    runId: v.id("workbenchRuns"),
  },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx);
    const run = await ctx.db.get(args.runId);
    if (!(run && canManageRun(user, run))) {
      throw new Error("Forbidden");
    }
    const name = args.name.trim();
    if (!name) {
      throw new Error("Run name is required");
    }
    if (name.length > 120) {
      throw new Error("Run name must be 120 characters or fewer");
    }
    await ctx.db.patch(args.runId, { name });
  },
});

export const remove = mutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx);
    const run = await ctx.db.get(args.runId);
    if (!(run && canManageRun(user, run))) {
      throw new Error("Forbidden");
    }
    const [turns, artifacts] = await Promise.all([
      ctx.db
        .query("workbenchTurns")
        .withIndex("by_runId", (q) => q.eq("runId", args.runId))
        .collect(),
      ctx.db
        .query("artifacts")
        .withIndex("by_runId", (q) => q.eq("runId", args.runId))
        .collect(),
    ]);
    for (const turn of turns) {
      for (const attachment of turn.attachments ?? []) {
        await ctx.storage.delete(attachment.storageId);
      }
      await ctx.db.delete(turn._id);
    }
    for (const artifact of artifacts) {
      await ctx.storage.delete(artifact.storageId);
      await ctx.db.delete(artifact._id);
    }
    await ctx.db.delete(args.runId);
  },
});

export const create = mutation({
  args: {
    attachments: v.optional(
      v.array(
        v.object({
          fileName: v.string(),
          storageId: v.id("_storage"),
        })
      )
    ),
    databaseId: v.id("databases"),
    harness: executionHarnessProvider,
    prompt: v.string(),
    version: v.string(),
    workflowCapabilityHash: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx);
    const prompt = args.prompt.trim();
    if (!prompt) {
      throw new Error("Prompt is required");
    }
    if (!VERSION_KEYS.has(args.version)) {
      throw new Error("Unsupported DHIS2 version");
    }
    const database = await ctx.db.get(args.databaseId);
    if (!database) {
      throw new Error("Database not found");
    }
    if (
      versionRank(args.version) <
      versionRank(lineForPatch(database.baseVersion))
    ) {
      throw new Error("The selected DHIS2 version is older than this database");
    }
    const runId = await ctx.db.insert("workbenchRuns", {
      databaseId: args.databaseId,
      databaseName: database.name,
      dumpUrl: database.dumpUrl,
      externalSandboxName: undefined,
      harness: args.harness,
      prompt,
      sandboxState: "running",
      startedByUserId: user._id,
      status: "running",
      version: args.version,
      workflowCapabilityHash: args.workflowCapabilityHash,
    });
    const turnId = await ctx.db.insert("workbenchTurns", {
      attachments: args.attachments,
      index: 1,
      prompt,
      runId,
      startedAt: Date.now(),
      status: "running",
      workflowCapabilityHash: args.workflowCapabilityHash,
    });
    return { runId, turnId };
  },
});

export const enqueue = mutation({
  args: {
    attachments: v.optional(
      v.array(
        v.object({
          fileName: v.string(),
          storageId: v.id("_storage"),
        })
      )
    ),
    prompt: v.string(),
    runId: v.id("workbenchRuns"),
    workflowCapabilityHash: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx);
    const run = await ctx.db.get(args.runId);
    if (!run) {
      throw new Error("Run not found");
    }
    if (!canManageRun(user, run)) {
      throw new Error("Forbidden");
    }
    if (run.status === "ended" || run.status === "failed") {
      throw new Error("This run cannot accept another turn");
    }
    const prompt = args.prompt.trim();
    if (!prompt) {
      throw new Error("Prompt is required");
    }
    const index = await nextTurnIndex(ctx, args.runId);
    const startsNow = run.status === "idle";
    if (startsNow) {
      await cancelIdleStop(ctx, run);
      await ctx.db.patch(args.runId, {
        idleStopScheduledId: undefined,
        status: "running",
      });
    }
    const turnId = await ctx.db.insert("workbenchTurns", {
      attachments: args.attachments,
      index,
      prompt,
      runId: args.runId,
      startedAt: Date.now(),
      status: startsNow ? "running" : "queued",
      workflowCapabilityHash: args.workflowCapabilityHash,
    });
    return { startsNow, turnId };
  },
});

export const removeQueuedTurn = mutation({
  args: { turnId: v.id("workbenchTurns") },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx);
    const turn = await ctx.db.get(args.turnId);
    if (!turn) {
      return;
    }
    const run = await ctx.db.get(turn.runId);
    if (!(run && canManageRun(user, run))) {
      throw new Error("Forbidden");
    }
    if (turn.status !== "queued") {
      throw new Error("Only queued turns can be removed");
    }
    for (const attachment of turn.attachments ?? []) {
      await ctx.storage.delete(attachment.storageId);
    }
    await ctx.db.delete(args.turnId);
  },
});

export const attachWorkflow = mutation({
  args: {
    externalSandboxName: v.string(),
    turnId: v.id("workbenchTurns"),
    workflowRunId: v.string(),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const turn = await requireWorkbenchTurnCapability(
      ctx,
      args.turnId,
      args.workflowToken
    );
    await Promise.all([
      ctx.db.patch(args.turnId, { workflowRunId: args.workflowRunId }),
      ctx.db.patch(turn.runId, {
        externalSandboxName: args.externalSandboxName,
      }),
    ]);
  },
});

export const markSandboxRunning = mutation({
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
    await ctx.db.patch(turn.runId, { sandboxState: "running" });
  },
});

export const workflowData = query({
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
    const finishedTurns = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId", (q) => q.eq("runId", run._id))
      .order("desc")
      .collect();
    const resumeFrom = finishedTurns.find(
      (candidate) =>
        candidate.index < turn.index && candidate.status === "finished"
    )?.resumeFrom;
    return {
      codexAuthJson: run.codexAuthJson,
      resumeFrom,
      run: {
        databaseName: run.databaseName,
        dumpUrl: run.dumpUrl,
        harness: run.harness,
        sandboxState: run.sandboxState,
        version: run.version,
      },
      turn: {
        attachments: await Promise.all(
          (turn.attachments ?? []).map(async (attachment) => ({
            fileName: attachment.fileName,
            url: await ctx.storage.getUrl(attachment.storageId),
          }))
        ),
        index: turn.index,
        prompt: turn.prompt,
        status: turn.status,
      },
    };
  },
});

export const turnStatus = query({
  args: {
    turnId: v.id("workbenchTurns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const turn = await ctx.db.get(args.turnId);
    if (!turn) {
      return "deleted" as const;
    }
    await requireWorkbenchTurnCapability(ctx, args.turnId, args.workflowToken);
    return turn.status;
  },
});

export const completeTurn = mutation({
  args: {
    codexAuthJson: v.optional(v.string()),
    resumeFrom: v.any(),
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
    if (turn.status === "cancelled") {
      return { nextTurnId: null };
    }
    if (turn.status !== "running" || run.status !== "running") {
      throw new Error("Turn is not running");
    }
    const now = Date.now();
    await ctx.db.patch(turn._id, {
      finishedAt: now,
      resumeFrom: args.resumeFrom,
      status: "finished",
    });
    const turns = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId", (q) => q.eq("runId", run._id))
      .order("asc")
      .collect();
    const next = turns.find((candidate) => candidate.status === "queued");
    if (next) {
      await ctx.db.patch(next._id, { startedAt: now, status: "running" });
      await ctx.db.patch(run._id, {
        codexAuthJson: args.codexAuthJson,
        lastTurnFinishedAt: now,
      });
      return { nextTurnId: next._id };
    }
    const scheduledId = await ctx.scheduler.runAfter(
      IDLE_STOP_DELAY_MS,
      internal.workbenchLifecycleActions.stopIdleSandbox,
      { runId: run._id }
    );
    await ctx.db.patch(run._id, {
      codexAuthJson: args.codexAuthJson,
      idleStopScheduledId: scheduledId,
      lastTurnFinishedAt: now,
      status: "idle",
    });
    return { nextTurnId: null };
  },
});

export const failTurn = mutation({
  args: {
    error: v.string(),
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
      return;
    }
    if (turn.status === "cancelled") {
      return;
    }
    const now = Date.now();
    await ctx.db.patch(turn._id, {
      error: args.error,
      finishedAt: now,
      status: "failed",
    });
    await ctx.db.patch(run._id, {
      lastTurnFinishedAt: now,
      status: "failed",
    });
  },
});

export const cancelCurrentTurn = mutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx);
    const run = await ctx.db.get(args.runId);
    if (!(run && canManageRun(user, run))) {
      throw new Error("Forbidden");
    }
    if (run.status !== "running") {
      throw new Error("Run is not running");
    }
    const turns = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId", (q) => q.eq("runId", args.runId))
      .order("desc")
      .collect();
    const current = turns.find((turn) => turn.status === "running");
    if (!current) {
      throw new Error("Running turn not found");
    }
    const now = Date.now();
    await ctx.db.patch(current._id, {
      finishedAt: now,
      status: "cancelled",
    });
    await ctx.db.patch(run._id, {
      idleStopScheduledId: undefined,
      lastTurnFinishedAt: now,
      sandboxState: "stopped",
      status: "idle",
    });
    return {
      externalSandboxName: run.externalSandboxName,
      harness: run.harness,
      workflowRunId: current.workflowRunId,
    };
  },
});

export const promoteQueuedTurn = mutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx);
    const run = await ctx.db.get(args.runId);
    if (!(run && canManageRun(user, run))) {
      throw new Error("Forbidden");
    }
    if (run.status !== "idle") {
      return null;
    }
    const turns = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId", (q) => q.eq("runId", args.runId))
      .order("asc")
      .collect();
    const next = turns.find((turn) => turn.status === "queued");
    if (!next) {
      return null;
    }
    await cancelIdleStop(ctx, run);
    await Promise.all([
      ctx.db.patch(next._id, { startedAt: Date.now(), status: "running" }),
      ctx.db.patch(run._id, {
        idleStopScheduledId: undefined,
        status: "running",
      }),
    ]);
    return next._id;
  },
});

export const end = mutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const user = await authComponent.getAuthUser(ctx);
    const run = await ctx.db.get(args.runId);
    if (!(run && canManageRun(user, run))) {
      throw new Error("Forbidden");
    }
    if (run.status === "ended" || run.status === "failed") {
      return { externalSandboxName: run.externalSandboxName };
    }
    await cancelIdleStop(ctx, run);
    const turns = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId", (q) => q.eq("runId", run._id))
      .collect();
    for (const turn of turns) {
      if (turn.status === "running") {
        await ctx.db.patch(turn._id, {
          finishedAt: Date.now(),
          status: "cancelled",
        });
      } else if (turn.status === "queued") {
        for (const attachment of turn.attachments ?? []) {
          await ctx.storage.delete(attachment.storageId);
        }
        await ctx.db.delete(turn._id);
      }
    }
    await ctx.db.patch(run._id, {
      idleStopScheduledId: undefined,
      lastTurnFinishedAt: Date.now(),
      sandboxState: "stopped",
      status: "ended",
    });
    return {
      externalSandboxName: run.externalSandboxName,
      harness: run.harness,
      workflowRunIds: turns
        .map((turn) => turn.workflowRunId)
        .filter((workflowRunId): workflowRunId is string =>
          Boolean(workflowRunId)
        ),
    };
  },
});

export const generateArtifactUploadUrl = mutation({
  args: {
    turnId: v.id("workbenchTurns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    await requireWorkbenchTurnCapability(ctx, args.turnId, args.workflowToken);
    return await ctx.storage.generateUploadUrl();
  },
});

export const addArtifact = mutation({
  args: {
    displayName: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
    turnId: v.id("workbenchTurns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const turn = await requireWorkbenchTurnCapability(
      ctx,
      args.turnId,
      args.workflowToken
    );
    return await ctx.db.insert("artifacts", {
      displayName: args.displayName,
      fileName: args.fileName,
      fileType: args.fileType,
      runId: turn.runId,
      storageId: args.storageId,
    });
  },
});
