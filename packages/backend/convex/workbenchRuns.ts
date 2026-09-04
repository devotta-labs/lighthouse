import { v } from "convex/values";

import { WORKBENCH_LIMITS } from "../src/workbench";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import {
  httpAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import {
  authUserNames,
  requireRole,
  requireWorkbenchTurnCapability,
} from "./authHelpers";
import { executionHarnessProvider } from "./schema";

const IDLE_STOP_DELAY_MS = 30 * 60 * 1000;
const RUN_LIST_LIMIT = 100;
const TURN_LIMIT = 200;
const ARTIFACT_LIMIT = 200;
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

interface ArtifactMetadataInput {
  displayName: string;
  fileName: string;
  fileType: string;
}

const validateArtifactMetadata = ({
  displayName: rawDisplayName,
  fileName: rawFileName,
  fileType: rawFileType,
}: ArtifactMetadataInput): ArtifactMetadataInput => {
  const displayName = rawDisplayName.trim();
  const fileName = rawFileName.trim();
  const fileType = rawFileType.trim();
  if (
    !(
      fileName &&
      fileName.length <= WORKBENCH_LIMITS.fileNameCharacters &&
      displayName &&
      displayName.length <= 120 &&
      fileType &&
      fileType.length <= 200
    )
  ) {
    throw new Error("Artifact metadata is invalid");
  }
  return { displayName, fileName, fileType };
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
  startedByName,
  startedByUserId: run.startedByUserId,
  status: run.status,
});

const safeTurn = (turn: Doc<"workbenchTurns">) => ({
  _creationTime: turn._creationTime,
  _id: turn._id,
  attachments: (turn.attachments ?? []).map(({ fileName }) => ({ fileName })),
  error: turn.error,
  finishedAt: turn.finishedAt,
  index: turn.index,
  prompt: turn.prompt,
  runId: turn.runId,
  startedAt: turn.startedAt,
  status: turn.status,
  workflowRunId: turn.workflowRunId,
});

const safeArtifact = async (
  ctx: Pick<QueryCtx, "storage">,
  artifact: Doc<"artifacts">
) => ({
  _creationTime: artifact._creationTime,
  _id: artifact._id,
  displayName: artifact.displayName,
  fileName: artifact.fileName,
  fileType: artifact.fileType,
  runId: artifact.runId,
  url: await ctx.storage.getUrl(artifact.storageId),
});

const memberNamesForRuns = async (
  ctx: QueryCtx,
  runs: readonly Doc<"workbenchRuns">[]
): Promise<Map<string, string>> =>
  await authUserNames(
    ctx,
    runs.filter((run) => !run.startedByName).map((run) => run.startedByUserId)
  );

async function nextTurnIndex(
  ctx: Pick<MutationCtx, "db">,
  runId: Id<"workbenchRuns">
): Promise<number> {
  const latest = await ctx.db
    .query("workbenchTurns")
    .withIndex("by_runId", (q) => q.eq("runId", runId))
    .order("desc")
    .first();
  const index = (latest?.index ?? 0) + 1;
  if (index > TURN_LIMIT) {
    throw new Error(`A Workbench run supports at most ${TURN_LIMIT} turns`);
  }
  return index;
}

async function cancelIdleStop(
  ctx: Pick<MutationCtx, "scheduler">,
  run: Doc<"workbenchRuns">
): Promise<void> {
  if (run.idleStopScheduledId) {
    await ctx.scheduler.cancel(run.idleStopScheduledId).catch(() => undefined);
  }
}

async function transitionToIdle(
  ctx: MutationCtx,
  run: Doc<"workbenchRuns">,
  now: number
): Promise<void> {
  const scheduledId = await ctx.scheduler.runAfter(
    IDLE_STOP_DELAY_MS,
    internal.workbenchLifecycleActions.stopIdleSandbox,
    { idleSince: now, runId: run._id }
  );
  await ctx.db.patch(run._id, {
    cleanupError: undefined,
    codexAuthJson: undefined,
    externalSandboxName: undefined,
    idleStopScheduledId: scheduledId,
    lastTurnFinishedAt: now,
    sandboxState: undefined,
    status: "idle",
    workflowCapabilityHash: undefined,
  });
}

async function firstQueuedTurn(
  ctx: Pick<MutationCtx, "db">,
  runId: Id<"workbenchRuns">
): Promise<Doc<"workbenchTurns"> | null> {
  return await ctx.db
    .query("workbenchTurns")
    .withIndex("by_runId_and_status_and_index", (q) =>
      q.eq("runId", runId).eq("status", "queued")
    )
    .order("asc")
    .first();
}

async function promoteNextTurn(
  ctx: MutationCtx,
  run: Doc<"workbenchRuns">,
  workflowCapabilityHash: string,
  workflowCapabilityToken: string,
  now: number
): Promise<Id<"workbenchTurns"> | null> {
  const next = await firstQueuedTurn(ctx, run._id);
  if (!next) {
    await transitionToIdle(ctx, run, now);
    return null;
  }
  await ctx.db.patch(next._id, {
    startedAt: now,
    status: "running",
    workflowCapabilityHash,
    workflowCapabilityToken,
  });
  await ctx.db.patch(run._id, {
    cleanupError: undefined,
    codexAuthJson: undefined,
    externalSandboxName: undefined,
    idleStopScheduledId: undefined,
    lastTurnFinishedAt: now,
    sandboxState: undefined,
    status: "running",
    workflowCapabilityHash: undefined,
  });
  return next._id;
}

async function prepareNextTurn(
  ctx: MutationCtx,
  run: Doc<"workbenchRuns">,
  workflowCapabilityHash: string,
  workflowCapabilityToken: string,
  now: number
): Promise<Id<"workbenchTurns"> | null> {
  const next = await firstQueuedTurn(ctx, run._id);
  if (!next) {
    await transitionToIdle(ctx, run, now);
    return null;
  }
  await ctx.db.patch(next._id, {
    workflowCapabilityHash,
    workflowCapabilityToken,
  });
  await ctx.db.patch(run._id, {
    cleanupError: undefined,
    idleStopScheduledId: undefined,
    status: "queued",
  });
  return next._id;
}

async function consumeUploads(
  ctx: MutationCtx,
  ownerUserId: string,
  uploadIds: readonly Id<"workbenchUploads">[]
): Promise<NonNullable<Doc<"workbenchTurns">["attachments"]>> {
  if (uploadIds.length > WORKBENCH_LIMITS.attachmentsPerTurn) {
    throw new Error(
      `A turn supports at most ${WORKBENCH_LIMITS.attachmentsPerTurn} attachments`
    );
  }
  if (new Set(uploadIds).size !== uploadIds.length) {
    throw new Error("Duplicate attachments are not allowed");
  }

  const attachments: NonNullable<Doc<"workbenchTurns">["attachments"]> = [];
  for (const uploadId of uploadIds) {
    const upload = await ctx.db.get(uploadId);
    if (
      !(
        upload &&
        upload.ownerUserId === ownerUserId &&
        upload.status === "ready" &&
        upload.storageId
      )
    ) {
      throw new Error("Attachment does not belong to the current user");
    }
    const metadata = await ctx.db.system.get("_storage", upload.storageId);
    if (!metadata || metadata.size !== upload.size) {
      throw new Error("Attachment metadata is invalid");
    }
    attachments.push({
      fileName: upload.fileName,
      storageId: upload.storageId,
      uploadId: upload._id,
    });
  }
  const consumedAt = Date.now();
  for (const uploadId of uploadIds) {
    await ctx.db.patch(uploadId, { consumedAt, status: "consumed" });
  }
  return attachments;
}

async function deleteTurnAttachments(
  ctx: MutationCtx,
  turn: Doc<"workbenchTurns">
): Promise<void> {
  for (const attachment of turn.attachments ?? []) {
    await ctx.storage.delete(attachment.storageId);
    if (attachment.uploadId) {
      await ctx.db.delete(attachment.uploadId);
    }
  }
}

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
      runs: runs.map((run) => ({
        ...safeRun(
          run,
          run.startedByName ??
            names.get(run.startedByUserId) ??
            "Unknown member"
        ),
        canManage: true,
      })),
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
    const [turnsDescending, artifacts, names] = await Promise.all([
      ctx.db
        .query("workbenchTurns")
        .withIndex("by_runId", (q) => q.eq("runId", runId))
        .order("desc")
        .take(TURN_LIMIT),
      ctx.db
        .query("artifacts")
        .withIndex("by_runId", (q) => q.eq("runId", runId))
        .order("desc")
        .take(ARTIFACT_LIMIT),
      memberNamesForRuns(ctx, [run]),
    ]);
    const startedByName =
      run.startedByName ?? names.get(run.startedByUserId) ?? "Unknown member";
    return {
      artifacts: await Promise.all(
        artifacts.map(async (artifact) => await safeArtifact(ctx, artifact))
      ),
      canManage: true,
      run: safeRun(run, startedByName),
      turns: turnsDescending.reverse().map(safeTurn),
    };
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

export const generateAttachmentUploadUrl = mutation({
  args: {
    contentType: v.string(),
    fileName: v.string(),
    size: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "admin");
    const fileName = args.fileName.trim();
    if (!(fileName && fileName.length <= WORKBENCH_LIMITS.fileNameCharacters)) {
      throw new Error("Attachment filename is invalid");
    }
    if (
      !(
        Number.isInteger(args.size) &&
        args.size > 0 &&
        args.size <= WORKBENCH_LIMITS.attachmentBytes
      )
    ) {
      throw new Error("Attachment size is invalid");
    }
    const contentType = args.contentType.trim() || "application/octet-stream";
    if (contentType.length > 200) {
      throw new Error("Attachment content type is invalid");
    }
    const createdAt = Date.now();
    const uploadId = await ctx.db.insert("workbenchUploads", {
      contentType,
      createdAt,
      fileName,
      ownerUserId: user._id,
      size: args.size,
      status: "pending",
    });
    return { uploadId, uploadUrl: await ctx.storage.generateUploadUrl() };
  },
});

export const finalizeAttachmentUpload = mutation({
  args: {
    storageId: v.id("_storage"),
    uploadId: v.id("workbenchUploads"),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "admin");
    const upload = await ctx.db.get(args.uploadId);
    if (
      !(
        upload &&
        upload.ownerUserId === user._id &&
        upload.status === "pending"
      )
    ) {
      throw new Error("Attachment upload is not available");
    }
    const [metadata, existing] = await Promise.all([
      ctx.db.system.get("_storage", args.storageId),
      ctx.db
        .query("workbenchUploads")
        .withIndex("by_storageId", (q) => q.eq("storageId", args.storageId))
        .unique(),
    ]);
    if (existing) {
      throw new Error("Attachment storage object has already been claimed");
    }
    if (
      !(
        metadata &&
        metadata._creationTime >= upload.createdAt &&
        metadata.size === upload.size &&
        metadata.size <= WORKBENCH_LIMITS.attachmentBytes &&
        (!metadata.contentType || metadata.contentType === upload.contentType)
      )
    ) {
      throw new Error("Uploaded attachment does not match its reservation");
    }
    await ctx.db.patch(args.uploadId, {
      status: "ready",
      storageId: args.storageId,
    });
    return { uploadId: args.uploadId };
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
      ...(database
        ? {
            databaseId: database._id,
            databaseName: database.name,
            dumpUrl: database.dumpUrl,
          }
        : {}),
      harness: args.harness,
      prompt,
      startedByName: user.name,
      startedByUserId: user._id,
      status: "queued",
    });
    const turnId = await ctx.db.insert("workbenchTurns", {
      attachments: attachments.length > 0 ? attachments : undefined,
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
      resumeFrom: previousFinished?.resumeFrom,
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

export const completeTurn = mutation({
  args: {
    nextWorkflowCapabilityHash: v.string(),
    nextWorkflowCapabilityToken: v.string(),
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
    await ctx.db.patch(turn._id, {
      finishedAt: now,
      resumeFrom: args.resumeFrom,
      status: "finished",
    });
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
      return { harness: run.harness, workflowRunIds: [] as string[] };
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
    for (const artifact of artifacts) {
      await ctx.storage.delete(artifact.storageId);
      await ctx.db.delete(artifact._id);
    }
    await ctx.db.delete(args.runId);
  },
});

export const authorizeArtifactUpload = internalQuery({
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
      throw new Error("Artifacts can only be added to a running turn");
    }
    return true;
  },
});

export const commitArtifactUpload = internalMutation({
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
    if (turn.status !== "running") {
      throw new Error("Artifacts can only be added to a running turn");
    }
    const artifactMetadata = validateArtifactMetadata(args);
    const [metadata, existing] = await Promise.all([
      ctx.db.system.get("_storage", args.storageId),
      ctx.db
        .query("artifacts")
        .withIndex("by_runId", (q) => q.eq("runId", turn.runId))
        .take(ARTIFACT_LIMIT),
    ]);
    if (
      !(
        metadata &&
        metadata.size > 0 &&
        metadata.size <= WORKBENCH_LIMITS.attachmentBytes &&
        (!metadata.contentType || metadata.contentType === args.fileType)
      )
    ) {
      throw new Error("Artifact is missing or too large");
    }
    if (existing.length >= ARTIFACT_LIMIT) {
      throw new Error(`A run supports at most ${ARTIFACT_LIMIT} artifacts`);
    }
    return await ctx.db.insert("artifacts", {
      ...artifactMetadata,
      runId: turn.runId,
      storageId: args.storageId,
    });
  },
});

const bearerToken = (request: Request): string | null => {
  const authorization = request.headers.get("authorization");
  return authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim() || null
    : null;
};

export const uploadArtifact = httpAction(async (ctx, request) => {
  const url = new URL(request.url);
  const turnId = url.searchParams.get("turnId");
  const workflowToken = bearerToken(request);
  const rawMetadata = {
    displayName: url.searchParams.get("displayName") ?? "",
    fileName: url.searchParams.get("fileName") ?? "",
    fileType: request.headers.get("content-type") ?? "",
  };
  if (!(turnId && workflowToken)) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  let artifactMetadata: ArtifactMetadataInput;
  try {
    artifactMetadata = validateArtifactMetadata(rawMetadata);
    const authorized: boolean = await ctx.runQuery(
      internal.workbenchRuns.authorizeArtifactUpload,
      {
        turnId: turnId as Id<"workbenchTurns">,
        workflowToken,
      }
    );
    if (!authorized) {
      throw new Error("Not authenticated");
    }
  } catch {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const declaredSize = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(declaredSize) &&
    declaredSize > WORKBENCH_LIMITS.attachmentBytes
  ) {
    return Response.json({ error: "Artifact is too large" }, { status: 413 });
  }
  const bytes = await request.arrayBuffer();
  if (
    bytes.byteLength === 0 ||
    bytes.byteLength > WORKBENCH_LIMITS.attachmentBytes
  ) {
    return Response.json(
      { error: "Artifact is empty or too large" },
      { status: 413 }
    );
  }

  const storageId = await ctx.storage.store(
    new Blob([bytes], { type: artifactMetadata.fileType })
  );
  try {
    const artifactId: Id<"artifacts"> = await ctx.runMutation(
      internal.workbenchRuns.commitArtifactUpload,
      {
        ...artifactMetadata,
        storageId,
        turnId: turnId as Id<"workbenchTurns">,
        workflowToken,
      }
    );
    return Response.json({ artifactId }, { status: 201 });
  } catch {
    await ctx.storage.delete(storageId);
    return Response.json(
      { error: "Artifact could not be recorded" },
      { status: 409 }
    );
  }
});
