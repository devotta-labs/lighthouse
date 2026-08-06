import { v } from "convex/values";

import { recordParticipantUserId } from "../src/participants";
import { mutation, query } from "./_generated/server";
import {
  currentAuthUserId,
  requireAuthenticatedUser,
  requireRunCapability,
} from "./authHelpers";
import {
  executionHarnessProvider,
  harnessFeedbackCategory,
  runResult,
  ticketSnapshot,
} from "./schema";

const MAX_CONCURRENT_RUNS = {
  "claude-code": 1,
  codex: 1,
} as const;

export const ticketStatusForVerdict = {
  needsHuman: "needsHuman",
  notReproducible: "notReproducible",
  reproduced: "reproduced",
} as const;

export const get = query({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);
    const run = await ctx.db.get(args.runId);
    if (!run) {
      return null;
    }
    return { ...run, workflowCapabilityHash: undefined };
  },
});

export const watch = query({
  args: { runId: v.string() },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const runId = ctx.db.normalizeId("triageRuns", args.runId);
    if (!runId) {
      return null;
    }
    const run = await ctx.db.get(runId);
    if (!run) {
      return null;
    }
    const ticket = await ctx.db.get(run.ticketId);
    return {
      run: { ...run, workflowCapabilityHash: undefined },
      ticket: ticket
        ? {
            _id: ticket._id,
            jiraKey: ticket.jiraKey,
            jiraUrl: ticket.jiraUrl,
            status: ticket.status,
            summary: ticket.summary,
          }
        : null,
    };
  },
});

export const artifactsForRun = query({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_runId", (q) => q.eq("runId", args.runId))
      .collect();
    return await Promise.all(
      artifacts.map(async (artifact) => ({
        ...artifact,
        url: await ctx.storage.getUrl(artifact.storageId),
      }))
    );
  },
});

export const start = mutation({
  args: {
    harness: executionHarnessProvider,
    ticketId: v.id("tickets"),
    ticketSnapshot,
    workflowCapabilityHash: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);
    const startedByUserId = await currentAuthUserId(ctx);
    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) {
      throw new Error("Ticket not found");
    }
    const runId = await ctx.db.insert("triageRuns", {
      harness: args.harness,
      startedByUserId,
      status: "queued",
      ticketId: args.ticketId,
      ticketSnapshot: args.ticketSnapshot,
      workflowCapabilityHash: args.workflowCapabilityHash,
    });
    await ctx.db.patch(args.ticketId, {
      latestHarness: args.harness,
      latestRunId: runId,
      participantUserIds: recordParticipantUserId(
        ticket.participantUserIds,
        startedByUserId
      ),
      status: "queued",
      statusChangedAt: Date.now(),
      statusSource: "agent",
    });
    return runId;
  },
});

export const attachWorkflow = mutation({
  args: {
    externalSandboxName: v.optional(v.string()),
    runId: v.id("triageRuns"),
    workflowRunId: v.string(),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    await requireRunCapability(ctx, args.runId, args.workflowToken);
    await ctx.db.patch(args.runId, {
      workflowRunId: args.workflowRunId,
      ...(args.externalSandboxName
        ? { externalSandboxName: args.externalSandboxName }
        : {}),
    });
  },
});

export const requestCancellation = mutation({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const run = await ctx.db.get(args.runId);
    if (!run) {
      return { status: "already_deleted" as const };
    }
    if (run.status === "succeeded" || run.status === "failed") {
      return { status: "finished" as const };
    }
    if (run.status === "queued" || run.status === "running") {
      await ctx.db.patch(args.runId, { status: "cancelling" });
    }
    return {
      externalSandboxName: run.externalSandboxName ?? null,
      started: run.startedAt !== undefined,
      status: "claimed" as const,
      workflowRunId: run.workflowRunId ?? null,
    };
  },
});

const CANCELLATION_BATCH_SIZE = 50;

export const finalizeCancellation = mutation({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const run = await ctx.db.get(args.runId);
    if (!run) {
      return { done: true as const };
    }
    if (run.status !== "cancelling") {
      throw new Error(`Run is ${run.status}, expected cancelling`);
    }

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_runId", (q) => q.eq("runId", args.runId))
      .take(CANCELLATION_BATCH_SIZE + 1);
    const artifactsToDelete = artifacts.slice(0, CANCELLATION_BATCH_SIZE);
    for (const artifact of artifactsToDelete) {
      await ctx.storage.delete(artifact.storageId);
      await ctx.db.delete(artifact._id);
    }
    if (artifacts.length > CANCELLATION_BATCH_SIZE) {
      return { done: false as const };
    }

    const remainingBatchSize =
      CANCELLATION_BATCH_SIZE - artifactsToDelete.length;
    const feedback = await ctx.db
      .query("harnessFeedback")
      .withIndex("by_runId", (q) => q.eq("runId", args.runId))
      .take(remainingBatchSize + 1);
    const feedbackToDelete = feedback.slice(0, remainingBatchSize);
    for (const row of feedbackToDelete) {
      await ctx.db.delete(row._id);
    }
    if (feedback.length > remainingBatchSize) {
      return { done: false as const };
    }

    const leases = await ctx.db
      .query("codexCredentials")
      .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", args.runId))
      .collect();
    for (const lease of leases) {
      await ctx.db.patch(lease._id, { leasedByRunId: undefined });
    }

    const ticket = await ctx.db.get(run.ticketId);
    if (ticket?.latestRunId === args.runId) {
      await ctx.db.patch(run.ticketId, {
        latestHarness: undefined,
        latestRunId: undefined,
        status: "open",
        statusChangedAt: Date.now(),
        statusSource: "agent",
      });
    }
    await ctx.db.delete(args.runId);
    return { done: true as const };
  },
});

export const claim = mutation({
  args: {
    runId: v.id("triageRuns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    if (run.status === "running") {
      return "claimed";
    }
    if (run.status !== "queued") {
      return "not_queued";
    }
    if (!run.harness) {
      throw new Error("Run harness is missing");
    }

    const activeRuns = await ctx.db
      .query("triageRuns")
      .withIndex("by_harness_and_status", (q) =>
        q.eq("harness", run.harness).eq("status", "running")
      )
      .take(MAX_CONCURRENT_RUNS[run.harness]);
    const cancellingRuns = await ctx.db
      .query("triageRuns")
      .withIndex("by_harness_and_status", (q) =>
        q.eq("harness", run.harness).eq("status", "cancelling")
      )
      .take(MAX_CONCURRENT_RUNS[run.harness]);
    if (
      activeRuns.length + cancellingRuns.length >=
      MAX_CONCURRENT_RUNS[run.harness]
    ) {
      return "at_capacity";
    }

    await ctx.db.patch(args.runId, {
      startedAt: Date.now(),
      status: "running",
    });
    const ticket = await ctx.db.get(run.ticketId);
    if (ticket && ticket.statusSource !== "human") {
      await ctx.db.patch(run.ticketId, {
        status: "triaging",
        statusChangedAt: Date.now(),
        statusSource: "agent",
      });
    }
    return "claimed";
  },
});

export const reportResult = mutation({
  args: {
    result: runResult,
    runId: v.id("triageRuns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    if (run.status === "succeeded") {
      return;
    }
    if (run.status !== "running") {
      throw new Error(`Run is ${run.status}, expected running`);
    }
    await ctx.db.patch(args.runId, {
      finishedAt: Date.now(),
      result: args.result,
      status: "succeeded",
    });
    const ticket = await ctx.db.get(run.ticketId);
    if (ticket && ticket.statusSource !== "human") {
      await ctx.db.patch(run.ticketId, {
        status: ticketStatusForVerdict[args.result.overallVerdict],
        statusChangedAt: Date.now(),
        statusSource: "agent",
      });
    }
  },
});

export const reportFailure = mutation({
  args: {
    error: v.string(),
    runId: v.id("triageRuns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    if (run.status !== "queued" && run.status !== "running") {
      return;
    }
    await ctx.db.patch(args.runId, {
      error: args.error,
      finishedAt: Date.now(),
      status: "failed",
    });
    const ticket = await ctx.db.get(run.ticketId);
    if (ticket && ticket.statusSource !== "human") {
      await ctx.db.patch(run.ticketId, {
        status: "failed",
        statusChangedAt: Date.now(),
        statusSource: "agent",
      });
    }
  },
});

export const reportHarnessFeedback = mutation({
  args: {
    category: harnessFeedbackCategory,
    detail: v.string(),
    runId: v.id("triageRuns"),
    summary: v.string(),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    return await ctx.db.insert("harnessFeedback", {
      category: args.category,
      detail: args.detail,
      runId: args.runId,
      summary: args.summary,
      ticketId: run.ticketId,
    });
  },
});

export const generateUploadUrl = mutation({
  args: {
    runId: v.id("triageRuns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    await requireRunCapability(ctx, args.runId, args.workflowToken);
    return await ctx.storage.generateUploadUrl();
  },
});

export const addArtifact = mutation({
  args: {
    displayName: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    runId: v.id("triageRuns"),
    storageId: v.id("_storage"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    await requireRunCapability(ctx, args.runId, args.workflowToken);
    return await ctx.db.insert("artifacts", {
      displayName: args.displayName,
      fileName: args.fileName,
      fileType: args.fileType,
      runId: args.runId,
      storageId: args.storageId,
    });
  },
});

export const getWorkflowStatus = query({
  args: {
    runId: v.id("triageRuns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    return { status: run.status };
  },
});
