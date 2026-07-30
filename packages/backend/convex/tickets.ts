import { v } from "convex/values"

import { mutation, query } from "./_generated/server"
import {
  requireAuthenticatedUser,
  requireAuthenticatedUserOrWorkflow,
} from "./authHelpers"

const BOARD_LIMIT = 500

export const board = query({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx)

    const tickets = await ctx.db
      .query("tickets")
      .order("desc")
      .take(BOARD_LIMIT)

    return await Promise.all(
      tickets.map(async (ticket) => {
        if (!ticket.latestRunId) return { ...ticket, harness: null }
        const run = await ctx.db.get(ticket.latestRunId)
        return { ...ticket, harness: run?.harness ?? null }
      })
    )
  },
})

export const importFromJira = mutation({
  args: {
    jiraKey: v.string(),
    summary: v.string(),
    jiraUrl: v.string(),
    issueType: v.optional(v.string()),
    workflowSecret: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUserOrWorkflow(ctx, args.workflowSecret)

    const ticket = {
      jiraKey: args.jiraKey,
      summary: args.summary,
      jiraUrl: args.jiraUrl,
      issueType: args.issueType,
    }
    const existing = await ctx.db
      .query("tickets")
      .withIndex("by_jiraKey", (q) => q.eq("jiraKey", args.jiraKey))
      .unique()
    if (existing) {
      await ctx.db.patch(existing._id, {
        summary: ticket.summary,
        jiraUrl: ticket.jiraUrl,
        issueType: ticket.issueType,
      })
      return existing._id
    }
    return await ctx.db.insert("tickets", {
      ...ticket,
      status: "open",
    })
  },
})

export const markReproduced = mutation({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx)

    await ctx.db.patch(args.ticketId, {
      status: "reproduced",
      statusSource: "human",
    })
  },
})

export const close = mutation({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx)

    await ctx.db.patch(args.ticketId, {
      status: "closed",
      statusSource: "human",
    })
  },
})
