import { v } from "convex/values";

import { resumeSessionStateSchema } from "../src/resume-state";
import { WORKBENCH_LIMITS } from "../src/workbench";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation, mutation, query } from "./_generated/server";
import {
  authUserNames,
  requireRole,
  requireWorkbenchTurnCapability,
} from "./authHelpers";
import { harnessDisabledError, requireHarnessEnabled } from "./harnessSettings";
import { executionHarnessProvider } from "./schema";
import { ARTIFACT_LIMIT, safeArtifact } from "./workbench/artifacts";
import { consumeUploads, deleteTurnAttachments } from "./workbench/attachments";
import {
  cancelIdleStop,
  firstQueuedTurn,
  nextTurnIndex,
  prepareNextTurn,
  promoteNextTurn,
  transitionToIdle,
  TURN_LIMIT,
} from "./workbench/turnState";

// Keep the existing Convex addresses for clients and in-flight workflows.
export {
  authorizeArtifactUpload,
  commitArtifactUpload,
  uploadArtifact,
} from "./workbench/artifacts";

export {
  finalizeAttachmentUpload,
  generateAttachmentUploadUrl,
} from "./workbench/attachments";

const RUN_LIST_LIMIT = 100;

const MESSAGE_DELETE_BATCH = 200;

const MESSAGE_DELETE_BATCH_BYTES = 4 * 1024 * 1024;

const TRANSCRIPT_MESSAGE_BYTES = 900 * 1024;

const byteLength = (value: Doc<"workbenchMessages">["message"]): number =>
  new TextEncoder().encode(JSON.stringify(value)).byteLength;

const validatePrompt = (rawPrompt: string): string => {
  const prompt = rawPrompt.trim();

  if (!prompt) {
    throw new Error("Prompt is required");
  }

  if (prompt.length > WORKBENCH_LIMITS.promptCharacters) {
    throw new Error(
      `Prompt must be ${WORKBENCH_LIMITS.promptCharacters} characters or fewer`
    );
  }

  return prompt;
};

const safeRun = (run: Doc<"workbenchRuns">, startedByName: string) => ({
  _creationTime: run._creationTime,
  _id: run._id,
  databaseId: run.databaseId,
  databaseName: run.databaseName,
  harness: run.harness,
  lastTurnFinishedAt: run.lastTurnFinishedAt,
  name: run.name,
  prompt: run.prompt,
  sharedInstances: run.sharedInstances ?? [],
  startedByName,
  startedByUserId: run.startedByUserId,
  status: run.status,
});

const safeTurn = async (ctx: QueryCtx, turn: Doc<"workbenchTurns">) => {
  // Denormalized on the turn; the message lookup only remains for turns written
  // before the field existed and can go away once
  // migrations.backfillWorkbenchTurnHasTranscript completes everywhere.
  const hasTranscript =
    turn.hasTranscript ??
    (await ctx.db
      .query("workbenchMessages")
      .withIndex("by_turnId", (q) => q.eq("turnId", turn._id))
      .first()) !== null;

  return {
    _creationTime: turn._creationTime,
    _id: turn._id,
    attachments: (turn.attachments ?? []).map(({ fileName, uploadId }) => ({
      fileName,
      uploadId,
    })),
    error: turn.error,
    finalResponse: turn.finalResponse,
    finishedAt: turn.finishedAt,
    hasTranscript,
    index: turn.index,
    prompt: turn.prompt,
    runId: turn.runId,
    startedAt: turn.startedAt,
    status: turn.status,
    workflowRunId: turn.workflowRunId,
  };
};

const memberNamesForRuns = async (
  ctx: QueryCtx,
  runs: readonly Doc<"workbenchRuns">[]
): Promise<Map<string, string>> =>
  await authUserNames(
    ctx,
    runs.flatMap((run) => (run.startedByName ? [] : [run.startedByUserId]))
  );

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireRole(ctx, "admin");

    const runs = await ctx.db
      .query("workbenchRuns")
      .order("desc")
      .take(RUN_LIST_LIMIT);

    const names = await memberNamesForRuns(ctx, runs);

    return {
      currentUserId: user._id,
      runs: runs.map((run) =>
        safeRun(
          run,
          run.startedByName ??
            names.get(run.startedByUserId) ??
            "Unknown member"
        )
      ),
    };
  },
});

export const get = query({
  args: { runId: v.string() },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const runId = ctx.db.normalizeId("workbenchRuns", args.runId);

    if (!runId) {
      return null;
    }

    const run = await ctx.db.get(runId);

    if (!run) {
      return null;
    }

    const [turnsDescending, names] = await Promise.all([
      ctx.db
        .query("workbenchTurns")
        .withIndex("by_runId", (q) => q.eq("runId", runId))
        .order("desc")
        .take(TURN_LIMIT),
      memberNamesForRuns(ctx, [run]),
    ]);

    const startedByName =
      run.startedByName ?? names.get(run.startedByUserId) ?? "Unknown member";

    return {
      run: safeRun(run, startedByName),
      turns: await Promise.all(
        turnsDescending.toReversed().map((turn) => safeTurn(ctx, turn))
      ),
    };
  },
});

// Separate subscription from `get` so artifact writes don't re-run the turn
// fan-out and turn updates don't re-resolve storage URLs.
export const artifactsForRun = query({
  args: { runId: v.string() },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const runId = ctx.db.normalizeId("workbenchRuns", args.runId);

    if (!runId) {
      return [];
    }

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_runId", (q) => q.eq("runId", runId))
      .order("desc")
      .take(ARTIFACT_LIMIT);

    return await Promise.all(
      artifacts.map(async (artifact) => await safeArtifact(ctx, artifact))
    );
  },
});

export const streamInfo = query({
  args: { turnId: v.id("workbenchTurns") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const turn = await ctx.db.get(args.turnId);

    if (!turn?.workflowRunId) {
      return null;
    }

    return { index: turn.index, workflowRunId: turn.workflowRunId };
  },
});

export const rename = mutation({
  args: { name: v.string(), runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");

    if (!(await ctx.db.get(args.runId))) {
      throw new Error("Run not found");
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

export const create = mutation({
  args: {
    attachmentUploadIds: v.optional(v.array(v.id("workbenchUploads"))),
    databaseId: v.optional(v.id("databases")),
    harness: executionHarnessProvider,
    prompt: v.string(),
    workflowCapabilityHash: v.string(),
    workflowCapabilityToken: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "admin");
    await requireHarnessEnabled(ctx, args.harness);
    const prompt = validatePrompt(args.prompt);

    const database = args.databaseId
      ? await ctx.db.get(args.databaseId)
      : undefined;

    if (args.databaseId && !database) {
      throw new Error("Database not found");
    }

    const attachments = await consumeUploads(
      ctx,
      user._id,
      args.attachmentUploadIds ?? []
    );

    const runId = await ctx.db.insert("workbenchRuns", {
      databaseId: database?._id,
      databaseName: database?.name,
      dumpUrl: database?.dumpUrl,
      harness: args.harness,
      prompt,
      startedByName: user.name,
      startedByUserId: user._id,
      status: "queued",
    });

    const turnId = await ctx.db.insert("workbenchTurns", {
      attachments: attachments.length > 0 ? attachments : undefined,
      hasTranscript: false,
      index: 1,
      prompt,
      runId,
      startedAt: Date.now(),
      status: "queued",
      workflowCapabilityHash: args.workflowCapabilityHash,
      workflowCapabilityToken: args.workflowCapabilityToken,
    });

    return { runId, turnId };
  },
});

export const enqueue = mutation({
  args: {
    attachmentUploadIds: v.optional(v.array(v.id("workbenchUploads"))),
    prompt: v.string(),
    runId: v.id("workbenchRuns"),
    workflowCapabilityHash: v.string(),
    workflowCapabilityToken: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "admin");
    const run = await ctx.db.get(args.runId);

    if (!run) {
      throw new Error("Run not found");
    }

    await requireHarnessEnabled(ctx, run.harness);

    if (run.status === "ended" || run.status === "failed") {
      throw new Error("This run cannot accept another turn");
    }

    if (run.cleanupKind === "delete") {
      throw new Error("This run is being deleted");
    }

    const prompt = validatePrompt(args.prompt);

    const attachments = await consumeUploads(
      ctx,
      user._id,
      args.attachmentUploadIds ?? []
    );

    const index = await nextTurnIndex(ctx, args.runId);

    const turnId = await ctx.db.insert("workbenchTurns", {
      attachments: attachments.length > 0 ? attachments : undefined,
      hasTranscript: false,
      index,
      prompt,
      runId: args.runId,
      startedAt: Date.now(),
      status: "queued",
    });

    const canStart = run.status === "idle";
    let startedTurnId: Id<"workbenchTurns"> | null = null;

    if (canStart) {
      const next = await firstQueuedTurn(ctx, args.runId);

      if (!next) {
        throw new Error("Queued turn not found");
      }

      if (run.cleanupKind === "stop") {
        await ctx.db.patch(next._id, {
          workflowCapabilityHash: args.workflowCapabilityHash,
          workflowCapabilityToken: args.workflowCapabilityToken,
        });
        startedTurnId = next._id;
      } else {
        await cancelIdleStop(ctx, run);
        startedTurnId = await prepareNextTurn(
          ctx,
          run,
          args.workflowCapabilityHash,
          args.workflowCapabilityToken,
          Date.now()
        );
      }
    }

    return { startedTurnId, turnId };
  },
});

export const activateNextQueuedTurn = mutation({
  args: {
    runId: v.id("workbenchRuns"),
    workflowCapabilityHash: v.string(),
    workflowCapabilityToken: v.string(),
  },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const run = await ctx.db.get(args.runId);

    if (!run) {
      return { state: "missing" as const };
    }

    const disabledError = await harnessDisabledError(ctx, run.harness);

    if (disabledError) {
      return { error: disabledError, state: "disabled" as const };
    }

    if (run.cleanupKind === "stop") {
      return { state: "cleanup" as const };
    }

    if (run.status !== "idle") {
      return { state: "unavailable" as const };
    }

    const next = await firstQueuedTurn(ctx, args.runId);

    if (!next) {
      return { state: "empty" as const };
    }

    await cancelIdleStop(ctx, run);

    const turnId = await prepareNextTurn(
      ctx,
      run,
      args.workflowCapabilityHash,
      args.workflowCapabilityToken,
      Date.now()
    );

    return turnId
      ? { state: "started" as const, turnId }
      : { state: "empty" as const };
  },
});

export const removeQueuedTurn = mutation({
  args: { turnId: v.id("workbenchTurns") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const turn = await ctx.db.get(args.turnId);

    if (!turn) {
      return;
    }

    if (turn.status !== "queued") {
      throw new Error("Only queued turns can be removed");
    }

    if (turn.workflowCapabilityHash) {
      throw new Error("End the run to remove the active queued turn");
    }

    await deleteTurnAttachments(ctx, turn);
    await ctx.db.delete(args.turnId);
  },
});

export const attachWorkflow = mutation({
  args: {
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

    if (turn.status !== "queued" && turn.status !== "running") {
      throw new Error("Cannot attach a workflow to an inactive turn");
    }

    if (turn.workflowRunId && turn.workflowRunId !== args.workflowRunId) {
      throw new Error("A different workflow is already attached to this turn");
    }

    await ctx.db.patch(args.turnId, { workflowRunId: args.workflowRunId });
  },
});

export const turnLaunchState = query({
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

    return { status: turn.status, workflowRunId: turn.workflowRunId };
  },
});

export const claimTurn = mutation({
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
      return "not_queued" as const;
    }

    if (turn.status === "running" && run.status === "running") {
      return "claimed" as const;
    }

    if (
      turn.status !== "queued" ||
      (run.status !== "queued" && run.status !== "idle") ||
      run.cleanupKind
    ) {
      return turn.status === "queued"
        ? ("at_capacity" as const)
        : ("not_queued" as const);
    }

    const now = Date.now();
    await ctx.db.patch(turn._id, { startedAt: now, status: "running" });
    await ctx.db.patch(run._id, { status: "running" });

    return "claimed" as const;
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

    const previousFinished = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId_and_status_and_index", (q) =>
        q.eq("runId", run._id).eq("status", "finished").lt("index", turn.index)
      )
      .order("desc")
      .first();

    return {
      resumeFrom: resumeSessionStateSchema
        .optional()
        .parse(previousFinished?.resumeFrom),
      run: {
        databaseName: run.databaseName,
        dumpUrl: run.dumpUrl,
        harness: run.harness,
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

const persistTurnTranscript = async (
  ctx: MutationCtx,
  turn: Doc<"workbenchTurns">,
  transcriptMessages: Doc<"workbenchMessages">["message"][] | undefined
): Promise<boolean> => {
  const canPersist =
    transcriptMessages !== undefined &&
    transcriptMessages.length <= WORKBENCH_LIMITS.transcriptMessages &&
    transcriptMessages.every(
      (message) => byteLength(message) <= TRANSCRIPT_MESSAGE_BYTES
    );

  if (canPersist) {
    const existingMessages = await ctx.db
      .query("workbenchMessages")
      .withIndex("by_turnId", (q) => q.eq("turnId", turn._id))
      .collect();

    for (const message of existingMessages) {
      await ctx.db.delete(message._id);
    }

    for (const [index, message] of transcriptMessages.entries()) {
      await ctx.db.insert("workbenchMessages", {
        index,
        message,
        runId: turn.runId,
        turnId: turn._id,
      });
    }
  }

  return canPersist;
};

export const completeTurn = mutation({
  args: {
    nextWorkflowCapabilityHash: v.string(),
    nextWorkflowCapabilityToken: v.string(),
    resumeFrom: v.any(),
    transcript: v.optional(
      v.object({
        finalResponse: v.optional(v.string()),
        messages: v.optional(v.array(v.any())),
      })
    ),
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
      return {
        completed: false,
        nextTurnId: null,
        nextWorkflowToken: null,
      };
    }

    if (turn.status === "finished") {
      const active = await ctx.db
        .query("workbenchTurns")
        .withIndex("by_runId_and_status_and_index", (q) =>
          q.eq("runId", run._id).eq("status", "running")
        )
        .first();

      return {
        completed: true,
        nextTurnId: active?._id ?? null,
        nextWorkflowToken: active?.workflowCapabilityToken ?? null,
      };
    }

    if (turn.status !== "running" || run.status !== "running") {
      throw new Error("Turn is not running");
    }

    const now = Date.now();
    const finalResponse = args.transcript?.finalResponse;
    const transcriptMessages = args.transcript?.messages;

    const canPersist = await persistTurnTranscript(
      ctx,
      turn,
      transcriptMessages
    );

    const turnPatch: Partial<Doc<"workbenchTurns">> = {
      finishedAt: now,
      resumeFrom: resumeSessionStateSchema.parse(args.resumeFrom),
      status: "finished",
    };

    if (canPersist) {
      turnPatch.hasTranscript = (transcriptMessages?.length ?? 0) > 0;
    }

    if (finalResponse !== undefined) {
      turnPatch.finalResponse = finalResponse.slice(
        0,
        WORKBENCH_LIMITS.finalResponseCharacters
      );
    }

    await ctx.db.patch(turn._id, turnPatch);

    const nextTurnId = await promoteNextTurn(
      ctx,
      run,
      args.nextWorkflowCapabilityHash,
      args.nextWorkflowCapabilityToken,
      now
    );

    return {
      completed: true,
      nextTurnId,
      nextWorkflowToken: nextTurnId ? args.nextWorkflowCapabilityToken : null,
    };
  },
});

export const transcript = query({
  args: { turnId: v.id("workbenchTurns") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");

    const messages = await ctx.db
      .query("workbenchMessages")
      .withIndex("by_turnId", (q) => q.eq("turnId", args.turnId))
      .order("asc")
      .take(WORKBENCH_LIMITS.transcriptMessages);

    return messages.length === 0
      ? null
      : messages.map((message) => message.message);
  },
});

export const failTurn = mutation({
  args: {
    error: v.string(),
    nextWorkflowCapabilityHash: v.string(),
    nextWorkflowCapabilityToken: v.string(),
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
      return {
        failed: false,
        nextTurnId: null,
        nextWorkflowToken: null,
      };
    }

    if (turn.status === "failed") {
      const running = await ctx.db
        .query("workbenchTurns")
        .withIndex("by_runId_and_status_and_index", (q) =>
          q.eq("runId", run._id).eq("status", "running")
        )
        .first();

      const active = running ?? (await firstQueuedTurn(ctx, run._id));

      return {
        failed: true,
        nextTurnId: active?.workflowCapabilityToken ? active._id : null,
        nextWorkflowToken: active?.workflowCapabilityToken ?? null,
      };
    }

    if (turn.status !== "queued" && turn.status !== "running") {
      return {
        failed: false,
        nextTurnId: null,
        nextWorkflowToken: null,
      };
    }

    const wasQueued = turn.status === "queued";
    const now = Date.now();
    await ctx.db.patch(turn._id, {
      error: args.error.slice(0, 4000),
      finishedAt: now,
      status: "failed",
    });

    const nextTurnId = await (wasQueued ? prepareNextTurn : promoteNextTurn)(
      ctx,
      run,
      args.nextWorkflowCapabilityHash,
      args.nextWorkflowCapabilityToken,
      now
    );

    return {
      failed: true,
      nextTurnId,
      nextWorkflowToken: nextTurnId ? args.nextWorkflowCapabilityToken : null,
    };
  },
});

export const cancelCurrentTurn = mutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const run = await ctx.db.get(args.runId);

    if (!run) {
      throw new Error("Run not found");
    }

    if (run.status !== "running") {
      throw new Error("Run is not running");
    }

    const current = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId_and_status_and_index", (q) =>
        q.eq("runId", args.runId).eq("status", "running")
      )
      .first();

    if (!current) {
      throw new Error("Running turn not found");
    }

    const previousFinished = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId_and_status_and_index", (q) =>
        q
          .eq("runId", args.runId)
          .eq("status", "finished")
          .lt("index", current.index)
      )
      .order("desc")
      .first();

    const now = Date.now();
    await ctx.db.patch(current._id, {
      finishedAt: now,
      status: "cancelled",
    });
    await transitionToIdle(ctx, run, now);

    return {
      canResume: previousFinished?.resumeFrom !== undefined,
      harness: run.harness,
      workflowRunId: current.workflowRunId,
    };
  },
});

export const end = mutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const run = await ctx.db.get(args.runId);

    if (!run) {
      throw new Error("Run not found");
    }

    if (run.status === "ended") {
      return { harness: run.harness, workflowRunIds: [] };
    }

    await cancelIdleStop(ctx, run);

    const turns = await ctx.db
      .query("workbenchTurns")
      .withIndex("by_runId", (q) => q.eq("runId", run._id))
      .take(TURN_LIMIT);

    const workflowRunIds: string[] = [];
    const now = Date.now();

    for (const turn of turns) {
      if (turn.workflowRunId) {
        workflowRunIds.push(turn.workflowRunId);
      }

      if (turn.status === "running") {
        await ctx.db.patch(turn._id, { finishedAt: now, status: "cancelled" });
      } else if (turn.status === "queued") {
        await deleteTurnAttachments(ctx, turn);
        await ctx.db.delete(turn._id);
      }
    }

    await ctx.db.patch(run._id, {
      cleanupError: undefined,
      cleanupKind: "delete",
      cleanupStartedAt: now,
      codexAuthJson: undefined,
      externalSandboxName: undefined,
      idleStopScheduledId: undefined,
      lastTurnFinishedAt: now,
      sandboxState: undefined,
      status: "ended",
      workflowCapabilityHash: undefined,
    });

    return { harness: run.harness, workflowRunIds };
  },
});

export const finishDeleteCleanup = mutation({
  args: { error: v.optional(v.string()), runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const run = await ctx.db.get(args.runId);

    if (run?.cleanupKind !== "delete") {
      return;
    }

    await ctx.db.patch(
      args.runId,
      args.error
        ? { cleanupError: args.error.slice(0, 4000) }
        : {
            cleanupError: undefined,
            cleanupKind: undefined,
            cleanupStartedAt: undefined,
          }
    );
  },
});

export const deleteRunMessages = internalMutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    const messages = ctx.db
      .query("workbenchMessages")
      .withIndex("by_runId", (q) => q.eq("runId", args.runId));

    let bytes = 0;
    let deleted = 0;
    let hasMore = false;

    for await (const message of messages) {
      await ctx.db.delete(message._id);
      deleted += 1;
      bytes += byteLength(message.message);

      if (
        deleted >= MESSAGE_DELETE_BATCH ||
        bytes >= MESSAGE_DELETE_BATCH_BYTES
      ) {
        hasMore = true;
        break;
      }
    }

    if (hasMore) {
      await ctx.scheduler.runAfter(
        0,
        internal.workbenchRuns.deleteRunMessages,
        args
      );
    }
  },
});

export const remove = mutation({
  args: { runId: v.id("workbenchRuns") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const run = await ctx.db.get(args.runId);

    if (!run) {
      return;
    }

    if (run.cleanupKind) {
      throw new Error("Sandbox cleanup has not completed");
    }

    if (run.status !== "ended" && run.status !== "failed") {
      throw new Error("End the run before deleting it");
    }

    const [turns, artifacts] = await Promise.all([
      ctx.db
        .query("workbenchTurns")
        .withIndex("by_runId", (q) => q.eq("runId", args.runId))
        .take(TURN_LIMIT),
      ctx.db
        .query("artifacts")
        .withIndex("by_runId", (q) => q.eq("runId", args.runId))
        .take(ARTIFACT_LIMIT),
    ]);

    for (const turn of turns) {
      await deleteTurnAttachments(ctx, turn);
      await ctx.db.delete(turn._id);
    }

    await ctx.scheduler.runAfter(
      0,
      internal.workbenchRuns.deleteRunMessages,
      args
    );

    for (const artifact of artifacts) {
      await ctx.storage.delete(artifact.storageId);
      await ctx.db.delete(artifact._id);
    }

    await ctx.db.delete(args.runId);
  },
});
