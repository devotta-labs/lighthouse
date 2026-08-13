import { v } from "convex/values";

import { toParticipants } from "../src/participants";
import { components } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { mutation, type QueryCtx, query } from "./_generated/server";
import { requireAuthenticatedUser, requireRole } from "./authHelpers";
import { stagesForRun } from "./runStages";
import { ticketStatusForVerdict } from "./runs";

const BOARD_LIMIT = 500;
const AUTH_USER_LOOKUP_BATCH_SIZE = 100;

function batches<T>(values: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let index = 0; index < values.length; index += size) {
    result.push(values.slice(index, index + size));
  }
  return result;
}

async function currentUserNames(
  ctx: QueryCtx,
  userIds: string[]
): Promise<Map<string, string>> {
  if (userIds.length === 0) {
    return new Map();
  }
  const pages = await Promise.all(
    batches(userIds, AUTH_USER_LOOKUP_BATCH_SIZE).map(async (batch) =>
      ctx.runQuery(components.betterAuth.adapter.findMany, {
        model: "user",
        paginationOpts: { cursor: null, numItems: batch.length },
        select: ["_id", "name"],
        where: [{ field: "_id", operator: "in", value: batch }],
      })
    )
  );
  const users = pages.flatMap(
    (page) => page.page as Array<{ _id: string; name: string }>
  );
  return new Map(users.map((user) => [user._id, user.name]));
}

export const board = query({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx);

    const tickets = await ctx.db
      .query("tickets")
      .order("desc")
      .take(BOARD_LIMIT);
    const participantUserIds = Array.from(
      new Set(tickets.flatMap((ticket) => ticket.participantUserIds ?? []))
    );
    const nameByUserId = await currentUserNames(ctx, participantUserIds);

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
        stages: stagesForRun(run),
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
