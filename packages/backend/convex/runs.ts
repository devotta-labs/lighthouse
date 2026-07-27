import { v } from "convex/values"

import { mutation, query } from "./_generated/server"
import { runResult, ticketSnapshot } from "./schema"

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

export const artifactsForRun = query({
  args: { runId: v.id("triageRuns") },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("artifacts")
      .withIndex("by_runId", (q) => q.eq("runId", args.runId))
      .collect()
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
    await ctx.db.patch(args.ticketId, {
      status: "triaging",
      statusSource: "agent",
      latestRunId: runId,
    })
    return runId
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
