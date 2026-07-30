import { v } from "convex/values"

import { mutation, query } from "./_generated/server"
import {
  executionHarnessProvider,
  harnessFeedbackCategory,
  runResult,
  ticketSnapshot,
} from "./schema"
import {
  requireAuthenticatedUser,
  requireAuthenticatedUserOrWorkflow,
} from "./authHelpers"

const MAX_CONCURRENT_RUNS = {
  "claude-code": 1,
  codex: 1,
} as const

const ticketStatusForVerdict = {
  reproduced: "reproduced",
  notReproducible: "notReproducible",
  needsHuman: "needsHuman",
} as const

export const get = query({
  args: {
    runId: v.id("triageRuns"),
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)
    return await ctx.db.get(args.runId)
  },
})

export const watch = query({
  args: {
    runId: v.id("triageRuns"),
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const run = await ctx.db.get(args.runId)
    if (!run) return null
    const ticket = await ctx.db.get(run.ticketId)
    return {
      run,
      ticket: ticket
        ? {
            _id: ticket._id,
            jiraKey: ticket.jiraKey,
            summary: ticket.summary,
            jiraUrl: ticket.jiraUrl,
            status: ticket.status,
          }
        : null,
    }
  },
})

export const artifactsForRun = query({
  args: {
    runId: v.id("triageRuns"),
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const artifacts = await ctx.db
      .query("artifacts")
      .withIndex("by_runId", (q) => q.eq("runId", args.runId))
      .collect()
    return await Promise.all(
      artifacts.map(async (artifact) => ({
        ...artifact,
        url: await ctx.storage.getUrl(artifact.storageId),
      }))
    )
  },
})

export const start = mutation({
  args: {
    ticketId: v.id("tickets"),
    harness: executionHarnessProvider,
    ticketSnapshot,
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const runId = await ctx.db.insert("triageRuns", {
      ticketId: args.ticketId,
      harness: args.harness,
      status: "queued",
      ticketSnapshot: args.ticketSnapshot,
    })
    const ticket = await ctx.db.get(args.ticketId)
    await ctx.db.patch(
      args.ticketId,
      ticket?.statusSource === "human"
        ? { latestRunId: runId }
        : {
            status: "queued",
            statusSource: "agent",
            latestRunId: runId,
          }
    )
    return runId
  },
})

export const attachWorkflow = mutation({
  args: {
    runId: v.id("triageRuns"),
    workflowRunId: v.string(),
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const run = await ctx.db.get(args.runId)
    if (!run) throw new Error("Run not found")
    await ctx.db.patch(args.runId, { workflowRunId: args.workflowRunId })
  },
})

export const cancelQueued = mutation({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx)

    const run = await ctx.db.get(args.runId)
    if (!run || run.status !== "queued") return null

    await ctx.db.patch(args.runId, {
      status: "cancelled",
      finishedAt: Date.now(),
    })

    const ticket = await ctx.db.get(run.ticketId)
    if (
      ticket?.latestRunId === args.runId &&
      ticket.status === "queued" &&
      ticket.statusSource !== "human"
    ) {
      await ctx.db.patch(run.ticketId, {
        status: "open",
        statusSource: "agent",
      })
    }

    return { workflowRunId: run.workflowRunId ?? null }
  },
})

export const claim = mutation({
  args: {
    runId: v.id("triageRuns"),
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const run = await ctx.db.get(args.runId)
    if (!run) throw new Error("Run not found")
    if (run.status === "running") return "claimed"
    if (run.status !== "queued") return "not_queued"
    if (!run.harness) throw new Error("Run harness is missing")

    const activeRuns = await ctx.db
      .query("triageRuns")
      .withIndex("by_harness_and_status", (q) =>
        q.eq("harness", run.harness).eq("status", "running")
      )
      .take(MAX_CONCURRENT_RUNS[run.harness])
    if (activeRuns.length >= MAX_CONCURRENT_RUNS[run.harness]) {
      return "at_capacity"
    }

    await ctx.db.patch(args.runId, {
      status: "running",
      startedAt: Date.now(),
    })
    const ticket = await ctx.db.get(run.ticketId)
    if (ticket && ticket.statusSource !== "human") {
      await ctx.db.patch(run.ticketId, {
        status: "triaging",
        statusSource: "agent",
      })
    }
    return "claimed"
  },
})

export const reportResult = mutation({
  args: {
    runId: v.id("triageRuns"),
    result: runResult,
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const run = await ctx.db.get(args.runId)
    if (!run) throw new Error("Run not found")
    if (run.status === "succeeded") return
    if (run.status !== "running") {
      throw new Error(`Run is ${run.status}, expected running`)
    }
    await ctx.db.patch(args.runId, {
      status: "succeeded",
      finishedAt: Date.now(),
      result: args.result,
    })
    const ticket = await ctx.db.get(run.ticketId)
    if (ticket && ticket.statusSource !== "human") {
      await ctx.db.patch(run.ticketId, {
        status: ticketStatusForVerdict[args.result.overallVerdict],
        statusSource: "agent",
      })
    }
  },
})

export const reportFailure = mutation({
  args: {
    runId: v.id("triageRuns"),
    error: v.string(),
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const run = await ctx.db.get(args.runId)
    if (!run || (run.status !== "queued" && run.status !== "running")) {
      return
    }
    await ctx.db.patch(args.runId, {
      status: "failed",
      finishedAt: Date.now(),
      error: args.error,
    })
    const ticket = await ctx.db.get(run.ticketId)
    if (ticket && ticket.statusSource !== "human") {
      await ctx.db.patch(run.ticketId, {
        status: "failed",
        statusSource: "agent",
      })
    }
  },
})

export const reportHarnessFeedback = mutation({
  args: {
    runId: v.id("triageRuns"),
    category: harnessFeedbackCategory,
    summary: v.string(),
    detail: v.string(),
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const run = await ctx.db.get(args.runId)
    if (!run) throw new Error("Run not found")
    return await ctx.db.insert("harnessFeedback", {
      runId: args.runId,
      ticketId: run.ticketId,
      category: args.category,
      summary: args.summary,
      detail: args.detail,
    })
  },
})

export const generateUploadUrl = mutation({
  args: { workflowSecret: v.optional(v.string()) },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)
    return await ctx.storage.generateUploadUrl()
  },
})

export const addArtifact = mutation({
  args: {
    runId: v.id("triageRuns"),
    displayName: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const run = await ctx.db.get(args.runId)
    if (!run) throw new Error("Run not found")
    return await ctx.db.insert("artifacts", {
      runId: args.runId,
      displayName: args.displayName,
      fileName: args.fileName,
      fileType: args.fileType,
      storageId: args.storageId,
    })
  },
})
