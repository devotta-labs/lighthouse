import { v } from "convex/values";

import { mutation, query } from "./_generated/server";
import { requireAuthenticatedUser } from "./authHelpers";

const BOARD_LIMIT = 500;

export const board = query({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx);

    const tickets = await ctx.db
      .query("tickets")
      .order("desc")
      .take(BOARD_LIMIT);

    return await Promise.all(
      tickets.map(async (ticket) => {
        if (ticket.status === "open" || !ticket.latestRunId) {
          return { ...ticket, harness: null };
        }
        const run = await ctx.db.get(ticket.latestRunId);
        return { ...ticket, harness: run?.harness ?? null };
      })
    );
  },
});

export const importFromJira = mutation({
  args: {
    issueType: v.optional(v.string()),
    jiraKey: v.string(),
    jiraUrl: v.string(),
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const ticket = {
      issueType: args.issueType,
      jiraKey: args.jiraKey,
      jiraUrl: args.jiraUrl,
      summary: args.summary,
    };
    const existing = await ctx.db
      .query("tickets")
      .withIndex("by_jiraKey", (q) => q.eq("jiraKey", args.jiraKey))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, {
        issueType: ticket.issueType,
        jiraUrl: ticket.jiraUrl,
        summary: ticket.summary,
      });
      return existing._id;
    }
    return await ctx.db.insert("tickets", {
      ...ticket,
      status: "open",
    });
  },
});
