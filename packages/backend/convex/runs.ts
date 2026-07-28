import { v } from "convex/values"

import { mutation, query } from "./_generated/server"
import { harnessFeedbackCategory, runResult, ticketSnapshot } from "./schema"

const ticketStatusForVerdict = {
  reproduced: "reproduced",
  notReproducible: "notReproducible",
  needsHuman: "needsHuman",
} as const

export const get = query({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.runId)
  },
})

export const watch = query({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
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
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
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
    ticketSnapshot,
  },
  handler: async (ctx, args) => {
    const runId = await ctx.db.insert("triageRuns", {
      ticketId: args.ticketId,
      status: "running",
      ticketSnapshot: args.ticketSnapshot,
      startedAt: Date.now(),
    })
    const ticket = await ctx.db.get(args.ticketId)
    await ctx.db.patch(
      args.ticketId,
      ticket?.statusSource === "human"
        ? { latestRunId: runId }
        : {
            status: "triaging",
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
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId)
    if (!run) throw new Error("Run not found")
    await ctx.db.patch(args.runId, { workflowRunId: args.workflowRunId })
  },
})

export const reportResult = mutation({
  args: {
    runId: v.id("triageRuns"),
    result: runResult,
  },
  handler: async (ctx, args) => {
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
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId)
    if (!run || run.status !== "running") return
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
  },
  handler: async (ctx, args) => {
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
  args: {},
  handler: async (ctx) => {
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
  },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId)
    if (!run) throw new Error("Run not found")
    return await ctx.db.insert("artifacts", args)
  },
})
