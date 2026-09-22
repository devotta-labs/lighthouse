import { v } from "convex/values";

import { toParticipants } from "../src/participants";
import type { Doc } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  authUserNames,
  requireAuthenticatedUser,
  requireRole,
} from "./authHelpers";
import { stagesForRun } from "./runStages";

const BOARD_LIMIT = 500;

export const board = query({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx);

    const tickets = await ctx.db
      .query("tickets")
      .order("desc")
      .take(BOARD_LIMIT);

    const nameByUserId = await authUserNames(
      ctx,
      tickets.flatMap((ticket) => ticket.participantUserIds ?? [])
    );

    return tickets.map((ticket) => ({
      ...ticket,
      harness:
        ticket.status === "open" || !ticket.latestRunId
          ? null
          : (ticket.latestHarness ?? null),
      participants: toParticipants(
        ticket.participantUserIds ?? [],
        nameByUserId
      ),
    }));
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

    const harnessFeedback = latestFinishedRun
      ? await ctx.db
          .query("harnessFeedback")
          .withIndex("by_runId", (q) => q.eq("runId", latestFinishedRun._id))
          .collect()
      : [];

    const enrichedRuns = runs.map((run) => {
      const isLatestFinishedRun = run._id === latestFinishedRun?._id;

      return {
        ...run,
        harnessFeedback: isLatestFinishedRun ? harnessFeedback : [],
        stages: stagesForRun(run),
        ticketSnapshot: undefined,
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
      statusChangedAt: Date.now(),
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
        restoredStatus = run.result.overallVerdict;
        break;
      }

      if (run.status === "failed") {
        restoredStatus = "failed";
        break;
      }
    }

    await ctx.db.patch(args.ticketId, {
      status: restoredStatus,
      statusChangedAt: Date.now(),
      statusSource: "agent",
    });
  },
});

export const remove = mutation({
  args: { ticketId: v.id("tickets") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");

    const ticket = await ctx.db.get(args.ticketId);

    if (!ticket) {
      throw new Error("Ticket not found");
    }

    const runs = await ctx.db
      .query("triageRuns")
      .withIndex("by_ticketId", (q) => q.eq("ticketId", args.ticketId))
      .collect();

    const hasActiveRun = runs.some(
      (run) =>
        run.status === "queued" ||
        run.status === "running" ||
        run.status === "cancelling"
    );

    if (hasActiveRun) {
      throw new Error("Cancel the active run before deleting");
    }

    for (const run of runs) {
      const artifacts = await ctx.db
        .query("artifacts")
        .withIndex("by_runId", (q) => q.eq("runId", run._id))
        .collect();

      for (const artifact of artifacts) {
        await ctx.storage.delete(artifact.storageId);
        await ctx.db.delete(artifact._id);
      }

      const feedback = await ctx.db
        .query("harnessFeedback")
        .withIndex("by_runId", (q) => q.eq("runId", run._id))
        .collect();

      for (const row of feedback) {
        await ctx.db.delete(row._id);
      }

      const leases = await ctx.db
        .query("codexCredentials")
        .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", run._id))
        .collect();

      for (const lease of leases) {
        await ctx.db.patch(lease._id, { leasedByRunId: undefined });
      }

      await ctx.db.delete(run._id);
    }

    await ctx.db.delete(args.ticketId);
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
      participantUserIds: [],
      status: "open",
      statusChangedAt: Date.now(),
    });
  },
});
