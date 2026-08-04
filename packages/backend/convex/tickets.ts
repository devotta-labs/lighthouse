import { v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import { requireAuthenticatedUser } from "./authHelpers";
import { ticketStatusForVerdict } from "./runs";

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

export const dashboard = query({
  args: { jiraKey: v.string() },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const ticket = await ctx.db
      .query("tickets")
      .withIndex("by_jiraKey", (q) => q.eq("jiraKey", args.jiraKey))
      .unique();
    if (!ticket) {
      return null;
    }

    const runs = await ctx.db
      .query("triageRuns")
      .withIndex("by_ticketId", (q) => q.eq("ticketId", ticket._id))
      .order("desc")
      .collect();

    const latestFinishedRun = runs.find(
      (run) => run.status === "succeeded" || run.status === "failed"
    );
    const [artifactRows, harnessFeedback] = latestFinishedRun
      ? await Promise.all([
          ctx.db
            .query("artifacts")
            .withIndex("by_runId", (q) => q.eq("runId", latestFinishedRun._id))
            .collect(),
          ctx.db
            .query("harnessFeedback")
            .withIndex("by_runId", (q) => q.eq("runId", latestFinishedRun._id))
            .collect(),
        ])
      : [[], []];
    const artifacts = await Promise.all(
      artifactRows.map(async (artifact) => ({
        ...artifact,
        url: await ctx.storage.getUrl(artifact.storageId),
      }))
    );
    const enrichedRuns = runs.map((run) => {
      const isLatestFinishedRun = run._id === latestFinishedRun?._id;
      return {
        ...run,
        artifacts: isLatestFinishedRun ? artifacts : [],
        harnessFeedback: isLatestFinishedRun ? harnessFeedback : [],
        workflowCapabilityHash: undefined,
      };
    });

    return { runs: enrichedRuns, ticket };
  },
});

export const close = mutation({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) {
      throw new Error("Ticket not found");
    }

    const latestRun = ticket.latestRunId
      ? await ctx.db.get(ticket.latestRunId)
      : null;
    const hasActiveRun =
      latestRun?.status === "queued" ||
      latestRun?.status === "running" ||
      latestRun?.status === "cancelling";
    if (hasActiveRun) {
      throw new Error("Cancel the active run before closing");
    }

    await ctx.db.patch(args.ticketId, {
      status: "closed",
      statusSource: "human",
    });
  },
});

export const reopen = mutation({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const ticket = await ctx.db.get(args.ticketId);
    if (!ticket) {
      throw new Error("Ticket not found");
    }
    if (ticket.status !== "closed") {
      return;
    }

    let restoredStatus: Doc<"tickets">["status"] = "open";
    const runs = ctx.db
      .query("triageRuns")
      .withIndex("by_ticketId", (q) => q.eq("ticketId", ticket._id))
      .order("desc");
    for await (const run of runs) {
      if (run.status === "succeeded" && run.result) {
        restoredStatus = ticketStatusForVerdict[run.result.overallVerdict];
        break;
      }
      if (run.status === "failed") {
        restoredStatus = "failed";
        break;
      }
    }

    await ctx.db.patch(args.ticketId, {
      status: restoredStatus,
      statusSource: "agent",
    });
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
