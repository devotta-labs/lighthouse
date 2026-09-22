import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "../../db/client";
import type { HarnessFeedback, Ticket } from "../../db/schema";
import { harnessFeedback, tickets, triageRuns } from "../../db/schema";
import { toParticipants } from "../../participants";
import { authUserNames } from "../../server/auth-helpers";
import {
  adminMutationProcedure,
  authedMutationProcedure,
  authedProcedure,
  router,
} from "../init";
import {
  deleteRunArtifacts,
  getTicket,
  getTriageRun,
  isActiveRunStatus,
  releaseRunLeases,
  triageRunSummaryView,
} from "./runs";

const BOARD_LIMIT = 500;

const ticketIdInput = z.object({ ticketId: z.uuid() });

export const ticketView = (ticket: Ticket) => ({
  createdAt: ticket.createdAt,
  id: ticket.id,
  issueType: ticket.issueType ?? undefined,
  jiraKey: ticket.jiraKey,
  jiraUrl: ticket.jiraUrl,
  latestHarness: ticket.latestHarness ?? undefined,
  latestRunId: ticket.latestRunId ?? undefined,
  participantUserIds: ticket.participantUserIds,
  status: ticket.status,
  statusChangedAt: ticket.statusChangedAt ?? undefined,
  statusSource: ticket.statusSource ?? undefined,
  summary: ticket.summary,
});

const harnessFeedbackView = (feedback: HarnessFeedback) => ({
  category: feedback.category,
  createdAt: feedback.createdAt,
  detail: feedback.detail,
  id: feedback.id,
  runId: feedback.runId,
  stage: feedback.stage ?? undefined,
  summary: feedback.summary,
  ticketId: feedback.ticketId,
});

const requireTicket = async (db: Db, ticketId: string): Promise<Ticket> => {
  const ticket = await getTicket(db, ticketId);

  if (!ticket) {
    throw new Error("Ticket not found");
  }

  return ticket;
};

export const ticketsRouter = router({
  board: authedProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select()
      .from(tickets)
      .orderBy(desc(tickets.createdAt), desc(tickets.id))
      .limit(BOARD_LIMIT);

    const nameByUserId = await authUserNames(
      ctx.db,
      rows.flatMap((ticket) => ticket.participantUserIds)
    );

    return rows.map((ticket) => ({
      ...ticketView(ticket),
      harness:
        ticket.status === "open" || !ticket.latestRunId
          ? null
          : (ticket.latestHarness ?? null),
      participants: toParticipants(ticket.participantUserIds, nameByUserId),
    }));
  }),

  close: authedMutationProcedure
    .input(ticketIdInput)
    .mutation(async ({ ctx, input }) => {
      const ticket = await requireTicket(ctx.db, input.ticketId);

      const latestRun = ticket.latestRunId
        ? await getTriageRun(ctx.db, ticket.latestRunId)
        : null;

      if (latestRun && isActiveRunStatus(latestRun.status)) {
        throw new Error("Cancel the active run before closing");
      }

      await ctx.db
        .update(tickets)
        .set({
          status: "closed",
          statusChangedAt: Date.now(),
          statusSource: "human",
        })
        .where(eq(tickets.id, input.ticketId));

      return null;
    }),

  dashboard: authedProcedure
    .input(z.object({ jiraKey: z.string() }))
    .query(async ({ ctx, input }) => {
      const [ticket] = await ctx.db
        .select()
        .from(tickets)
        .where(eq(tickets.jiraKey, input.jiraKey))
        .limit(1);

      if (!ticket) {
        return null;
      }

      const runs = await ctx.db
        .select()
        .from(triageRuns)
        .where(eq(triageRuns.ticketId, ticket.id))
        .orderBy(desc(triageRuns.createdAt), desc(triageRuns.id));

      const latestFinishedRun = runs.find(
        (run) => run.status === "succeeded" || run.status === "failed"
      );

      const feedback = latestFinishedRun
        ? await ctx.db
            .select()
            .from(harnessFeedback)
            .where(eq(harnessFeedback.runId, latestFinishedRun.id))
        : [];

      const feedbackViews = feedback.map(harnessFeedbackView);

      return {
        runs: runs.map((run) => ({
          ...triageRunSummaryView(run),
          harnessFeedback:
            run.id === latestFinishedRun?.id ? feedbackViews : [],
        })),
        ticket: ticketView(ticket),
      };
    }),

  importFromJira: authedMutationProcedure
    .input(
      z.object({
        issueType: z.string().optional(),
        jiraKey: z.string(),
        jiraUrl: z.string(),
        summary: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const [existing] = await ctx.db
        .select({ id: tickets.id })
        .from(tickets)
        .where(eq(tickets.jiraKey, input.jiraKey))
        .limit(1);

      if (existing) {
        await ctx.db
          .update(tickets)
          .set({
            issueType: input.issueType ?? null,
            jiraUrl: input.jiraUrl,
            summary: input.summary,
          })
          .where(eq(tickets.id, existing.id));

        return existing.id;
      }

      const [created] = await ctx.db
        .insert(tickets)
        .values({
          issueType: input.issueType ?? null,
          jiraKey: input.jiraKey,
          jiraUrl: input.jiraUrl,
          participantUserIds: [],
          status: "open",
          statusChangedAt: Date.now(),
          summary: input.summary,
        })
        .returning({ id: tickets.id });

      if (!created) {
        throw new Error("Could not import ticket");
      }

      return created.id;
    }),

  remove: adminMutationProcedure
    .input(ticketIdInput)
    .mutation(async ({ ctx, input }) => {
      await requireTicket(ctx.db, input.ticketId);

      const runs = await ctx.db
        .select({ id: triageRuns.id, status: triageRuns.status })
        .from(triageRuns)
        .where(eq(triageRuns.ticketId, input.ticketId));

      if (runs.some((run) => isActiveRunStatus(run.status))) {
        throw new Error("Cancel the active run before deleting");
      }

      const runIds = runs.map((run) => run.id);

      await deleteRunArtifacts(ctx.db, runIds);
      await releaseRunLeases(ctx.db, runIds);

      if (runIds.length > 0) {
        await ctx.db
          .delete(harnessFeedback)
          .where(inArray(harnessFeedback.runId, runIds));
        await ctx.db.delete(triageRuns).where(inArray(triageRuns.id, runIds));
      }

      await ctx.db.delete(tickets).where(eq(tickets.id, input.ticketId));

      return null;
    }),

  reopen: authedMutationProcedure
    .input(ticketIdInput)
    .mutation(async ({ ctx, input }) => {
      const ticket = await requireTicket(ctx.db, input.ticketId);

      if (ticket.status !== "closed") {
        return null;
      }

      let restoredStatus: Ticket["status"] = "open";

      const runs = await ctx.db
        .select({ result: triageRuns.result, status: triageRuns.status })
        .from(triageRuns)
        .where(eq(triageRuns.ticketId, ticket.id))
        .orderBy(desc(triageRuns.createdAt), desc(triageRuns.id));

      for (const run of runs) {
        if (run.status === "succeeded" && run.result) {
          restoredStatus = run.result.overallVerdict;
          break;
        }

        if (run.status === "failed") {
          restoredStatus = "failed";
          break;
        }
      }

      await ctx.db
        .update(tickets)
        .set({
          status: restoredStatus,
          statusChangedAt: Date.now(),
          statusSource: "agent",
        })
        .where(eq(tickets.id, input.ticketId));

      return null;
    }),
});
