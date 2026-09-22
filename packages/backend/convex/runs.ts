import { v } from "convex/values";

import { recordParticipantUserId } from "../src/participants";
import { validateGradedVerifierVerdict } from "../src/verifier-verdict";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { internalQuery, mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import {
  currentAuthUserId,
  requireAuthenticatedUser,
  requireRunCapability,
} from "./authHelpers";
import { requireHarnessEnabled } from "./harnessSettings";
import { stagesForRun } from "./runStages";
import {
  executionHarnessProvider,
  harnessFeedbackCategory,
  runResult,
  ticketSnapshot,
  triageStage,
  verifierVerdict,
} from "./schema";

const MAX_CONCURRENT_RUNS = {
  "claude-code": 1,
  codex: 1,
} as const;

const hasWorkflow = async (
  ctx: QueryCtx,
  workflowRunId: string
): Promise<boolean> => {
  const run = await ctx.db
    .query("triageRuns")
    .withIndex("by_workflowRunId", (q) => q.eq("workflowRunId", workflowRunId))
    .unique();

  return run !== null;
};

export const canAccessWorkflow = query({
  args: { workflowRunId: v.string() },
  handler: async (ctx, { workflowRunId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);

    return user ? hasWorkflow(ctx, workflowRunId) : false;
  },
  returns: v.boolean(),
});

// Harbor's HTTP action validates the API key before calling this function.
export const hasWorkflowInternal = internalQuery({
  args: { workflowRunId: v.string() },
  handler: (ctx, { workflowRunId }) => hasWorkflow(ctx, workflowRunId),
  returns: v.boolean(),
});

export const get = query({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);
    const run = await ctx.db.get(args.runId);

    if (!run) {
      return null;
    }

    return {
      ...run,
      stages: stagesForRun(run),
      workflowCapabilityHash: undefined,
    };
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

    const ticketRuns = await ctx.db
      .query("triageRuns")
      .withIndex("by_ticketId", (q) => q.eq("ticketId", run.ticketId))
      .order("asc")
      .collect();

    return {
      run: {
        ...run,
        stages: stagesForRun(run),
        ticketSnapshot: undefined,
        workflowCapabilityHash: undefined,
      },
      runNumber:
        ticketRuns.findIndex((ticketRun) => ticketRun._id === run._id) + 1,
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
    rerunNote: v.optional(v.string()),
    skipVerifier: v.optional(v.boolean()),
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

    await requireHarnessEnabled(ctx, args.harness);

    const existingRuns = await ctx.db
      .query("triageRuns")
      .withIndex("by_ticketId", (q) => q.eq("ticketId", args.ticketId))
      .order("desc")
      .collect();

    const activeRun = existingRuns.find(
      (run) =>
        run.status === "queued" ||
        run.status === "running" ||
        run.status === "cancelling"
    );

    if (activeRun) {
      throw new Error("This ticket already has an active run");
    }

    const rerunNote = args.rerunNote?.trim();

    if (existingRuns.length === 0 && args.skipVerifier) {
      throw new Error("The verifier can only be skipped on a rerun");
    }

    const runId = await ctx.db.insert("triageRuns", {
      harness: args.harness,
      rerunNote,
      skipVerifier: args.skipVerifier ?? false,
      stages: {
        triage: { status: "pending" },
        verifier: {
          status: args.skipVerifier ? "skipped" : "pending",
        },
      },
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

    const patch: Partial<Doc<"triageRuns">> = {
      workflowRunId: args.workflowRunId,
    };

    if (args.externalSandboxName) {
      patch.externalSandboxName = args.externalSandboxName;
    }

    await ctx.db.patch(args.runId, patch);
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

    if (run.result) {
      return;
    }

    if (run.status !== "running") {
      throw new Error(`Run is ${run.status}, expected running`);
    }

    await ctx.db.patch(args.runId, { result: args.result });
  },
});

export const reportVerifierVerdict = mutation({
  args: {
    runId: v.id("triageRuns"),
    verdict: verifierVerdict,
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    const stages = stagesForRun(run);

    if (run.verifierVerdict) {
      return;
    }

    if (run.status !== "running" || stages.verifier.status !== "running") {
      throw new Error("The verifier stage is not running");
    }

    if ("rubricVersion" in args.verdict) {
      const ticket = await ctx.db.get(run.ticketId);

      if (!ticket) {
        throw new Error("Ticket not found");
      }

      validateGradedVerifierVerdict(args.verdict, ticket.jiraKey);
    }

    await ctx.db.patch(args.runId, { verifierVerdict: args.verdict });
  },
});

export const startStage = mutation({
  args: {
    runId: v.id("triageRuns"),
    stage: triageStage,
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    const stages = stagesForRun(run);
    const current = stages[args.stage];

    if (current.status === "running") {
      return;
    }

    if (run.status !== "running" || current.status !== "pending") {
      throw new Error(`Cannot start ${args.stage} from ${current.status}`);
    }

    await ctx.db.patch(args.runId, {
      stages: {
        ...stages,
        [args.stage]: { startedAt: Date.now(), status: "running" },
      },
    });
  },
});

export const completeStage = mutation({
  args: {
    runId: v.id("triageRuns"),
    stage: triageStage,
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    const stages = stagesForRun(run);
    const current = stages[args.stage];

    if (current.status === "succeeded") {
      return;
    }

    if (run.status !== "running" || current.status !== "running") {
      throw new Error(`Cannot complete ${args.stage} from ${current.status}`);
    }

    await ctx.db.patch(args.runId, {
      stages: {
        ...stages,
        [args.stage]: {
          ...current,
          finishedAt: Date.now(),
          status: "succeeded",
        },
      },
    });
  },
});

export const getWorkflowData = query({
  args: {
    runId: v.id("triageRuns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);

    return {
      result: run.result ?? null,
      status: run.status,
      verifierVerdict: run.verifierVerdict ?? null,
    };
  },
});

export const finalizeGated = mutation({
  args: {
    runId: v.id("triageRuns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    const stages = stagesForRun(run);

    if (run.status === "succeeded") {
      return;
    }

    if (
      run.status !== "running" ||
      stages.verifier.status !== "succeeded" ||
      run.verifierVerdict?.gate !== "failed"
    ) {
      throw new Error(
        "The run does not have a completed failing verifier gate"
      );
    }

    const now = Date.now();
    await ctx.db.patch(args.runId, {
      finishedAt: now,
      stages: {
        ...stages,
        triage: { finishedAt: now, status: "skipped" },
      },
      status: "succeeded",
    });
    const ticket = await ctx.db.get(run.ticketId);

    if (ticket && ticket.statusSource !== "human") {
      await ctx.db.patch(run.ticketId, {
        status: "needsHuman",
        statusChangedAt: now,
        statusSource: "agent",
      });
    }
  },
});

export const finalizeTriage = mutation({
  args: {
    runId: v.id("triageRuns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);
    const stages = stagesForRun(run);

    if (run.status === "succeeded") {
      return;
    }

    if (
      run.status !== "running" ||
      stages.triage.status !== "succeeded" ||
      !run.result
    ) {
      throw new Error("The triage stage has not completed with a result");
    }

    const now = Date.now();
    await ctx.db.patch(args.runId, { finishedAt: now, status: "succeeded" });
    const ticket = await ctx.db.get(run.ticketId);

    if (ticket && ticket.statusSource !== "human") {
      await ctx.db.patch(run.ticketId, {
        status: run.result.overallVerdict,
        statusChangedAt: now,
        statusSource: "agent",
      });
    }
  },
});

export const reportFailure = mutation({
  args: {
    error: v.string(),
    runId: v.id("triageRuns"),
    stage: v.optional(triageStage),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);

    if (run.status !== "queued" && run.status !== "running") {
      return;
    }

    const stages = stagesForRun(run);

    const stage =
      args.stage ??
      (stages.verifier.status === "running" ? "verifier" : "triage");

    const stageState = stages[stage];

    const nextStages = {
      ...stages,
      [stage]: {
        ...stageState,
        error: args.error,
        finishedAt: Date.now(),
        status: "failed" as const,
      },
    };

    if (stage === "verifier" && stages.triage.status === "pending") {
      nextStages.triage = { finishedAt: Date.now(), status: "skipped" };
    }

    await ctx.db.patch(args.runId, {
      error: args.error,
      finishedAt: Date.now(),
      stages: nextStages,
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
    stage: v.optional(triageStage),
    summary: v.string(),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const run = await requireRunCapability(ctx, args.runId, args.workflowToken);

    return await ctx.db.insert("harnessFeedback", {
      category: args.category,
      detail: args.detail,
      runId: args.runId,
      stage: args.stage,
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
