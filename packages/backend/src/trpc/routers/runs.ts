import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "../../db/client";
import type { Artifact, Ticket, TriageRun } from "../../db/schema";
import {
  artifacts,
  codexCredentials,
  harnessFeedback,
  tickets,
  triageRuns,
} from "../../db/schema";
import { recordParticipantUserId } from "../../participants";
import type { RunStages } from "../../schemas";
import {
  executionHarnessProviderSchema,
  harnessFeedbackCategorySchema,
  runResultSchema,
  ticketSnapshotSchema,
  triageStageSchema,
  verifierVerdictSchema,
} from "../../schemas";
import { requireRunCapability } from "../../server/auth-helpers";
import { deleteFiles, fileUrl, generateUploadUrl } from "../../storage";
import { validateGradedVerifierVerdict } from "../../verifier-verdict";
import {
  authedMutationProcedure,
  authedProcedure,
  publicMutationProcedure,
  publicProcedure,
  router,
} from "../init";
import { requireHarnessEnabled } from "./harness-settings";

const MAX_CONCURRENT_RUNS = {
  "claude-code": 1,
  codex: 1,
} as const;

export const ACTIVE_RUN_STATUSES = ["queued", "running", "cancelling"] as const;

export const isActiveRunStatus = (status: TriageRun["status"]): boolean =>
  ACTIVE_RUN_STATUSES.some((active) => active === status);

const runIdSchema = z.uuid();

const capabilityInput = z.object({
  runId: runIdSchema,
  workflowToken: z.string(),
});

export const stagesForRun = (run: Pick<TriageRun, "stages">): RunStages =>
  run.stages;

export const triageRunView = (run: TriageRun) => ({
  createdAt: run.createdAt,
  error: run.error ?? undefined,
  externalSandboxName: run.externalSandboxName ?? undefined,
  finishedAt: run.finishedAt ?? undefined,
  harness: run.harness,
  id: run.id,
  rerunNote: run.rerunNote ?? undefined,
  result: run.result ?? undefined,
  skipVerifier: run.skipVerifier,
  stages: stagesForRun(run),
  startedAt: run.startedAt ?? undefined,
  startedByUserId: run.startedByUserId ?? undefined,
  status: run.status,
  ticketId: run.ticketId,
  ticketSnapshot: run.ticketSnapshot,
  verifierVerdict: run.verifierVerdict ?? undefined,
  workflowRunId: run.workflowRunId ?? undefined,
});

export const triageRunSummaryView = (run: TriageRun) => {
  const { ticketSnapshot: _snapshot, ...rest } = triageRunView(run);

  return rest;
};

export const artifactView = (artifact: Artifact) => ({
  createdAt: artifact.createdAt,
  displayName: artifact.displayName,
  fileName: artifact.fileName,
  fileType: artifact.fileType,
  id: artifact.id,
  runId: artifact.triageRunId ?? artifact.workbenchRunId ?? "",
  storageId: artifact.storageId,
  url: fileUrl(artifact.storageId),
});

export const triageRunArtifacts = async (db: Db, runId: string) => {
  const rows = await db
    .select()
    .from(artifacts)
    .where(eq(artifacts.triageRunId, runId));

  return rows.map(artifactView);
};

export const getTriageRun = async (
  db: Db,
  runId: string
): Promise<TriageRun | null> => {
  const [run] = await db
    .select()
    .from(triageRuns)
    .where(eq(triageRuns.id, runId))
    .limit(1);

  return run ?? null;
};

export const getTicket = async (
  db: Db,
  ticketId: string
): Promise<Ticket | null> => {
  const [ticket] = await db
    .select()
    .from(tickets)
    .where(eq(tickets.id, ticketId))
    .limit(1);

  return ticket ?? null;
};

const patchRun = async (
  db: Db,
  runId: string,
  patch: Partial<typeof triageRuns.$inferInsert>
) => {
  await db.update(triageRuns).set(patch).where(eq(triageRuns.id, runId));
};

const setAgentTicketStatus = async (
  db: Db,
  ticketId: string,
  status: Ticket["status"],
  now: number
) => {
  const ticket = await getTicket(db, ticketId);

  if (ticket && ticket.statusSource !== "human") {
    await db
      .update(tickets)
      .set({ status, statusChangedAt: now, statusSource: "agent" })
      .where(eq(tickets.id, ticketId));
  }
};

export const releaseRunLeases = async (db: Db, runIds: readonly string[]) => {
  if (runIds.length === 0) {
    return;
  }

  await db
    .update(codexCredentials)
    .set({ leasedByRunId: null })
    .where(inArray(codexCredentials.leasedByRunId, [...runIds]));
};

export const deleteRunArtifacts = async (db: Db, runIds: readonly string[]) => {
  if (runIds.length === 0) {
    return;
  }

  const deleted = await db
    .delete(artifacts)
    .where(inArray(artifacts.triageRunId, [...runIds]))
    .returning({ storageId: artifacts.storageId });

  await deleteFiles(
    db,
    deleted.map((artifact) => artifact.storageId)
  );
};

export const hasWorkflow = async (
  db: Db,
  workflowRunId: string
): Promise<boolean> => {
  const [run] = await db
    .select({ id: triageRuns.id })
    .from(triageRuns)
    .where(eq(triageRuns.workflowRunId, workflowRunId))
    .limit(1);

  return run !== undefined;
};

export const runsRouter = router({
  addArtifact: publicMutationProcedure
    .input(
      capabilityInput.extend({
        displayName: z.string(),
        fileName: z.string(),
        fileType: z.string(),
        storageId: z.uuid(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await requireRunCapability(ctx.db, input.runId, input.workflowToken);

      const [artifact] = await ctx.db
        .insert(artifacts)
        .values({
          displayName: input.displayName,
          fileName: input.fileName,
          fileType: input.fileType,
          storageId: input.storageId,
          triageRunId: input.runId,
        })
        .returning({ id: artifacts.id });

      if (!artifact) {
        throw new Error("Could not add artifact");
      }

      return artifact.id;
    }),

  artifactsForRun: authedProcedure
    .input(z.object({ runId: runIdSchema }))
    .query(
      async ({ ctx, input }) => await triageRunArtifacts(ctx.db, input.runId)
    ),

  attachWorkflow: publicMutationProcedure
    .input(
      capabilityInput.extend({
        externalSandboxName: z.string().optional(),
        workflowRunId: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await requireRunCapability(ctx.db, input.runId, input.workflowToken);

      const patch: Partial<typeof triageRuns.$inferInsert> = {
        workflowRunId: input.workflowRunId,
      };

      if (input.externalSandboxName) {
        patch.externalSandboxName = input.externalSandboxName;
      }

      await patchRun(ctx.db, input.runId, patch);

      return null;
    }),

  canAccessWorkflow: publicProcedure
    .input(z.object({ workflowRunId: z.string() }))
    .query(async ({ ctx, input }) =>
      ctx.user ? await hasWorkflow(ctx.db, input.workflowRunId) : false
    ),

  claim: publicMutationProcedure
    .input(capabilityInput)
    .mutation(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      if (run.status === "running") {
        return "claimed" as const;
      }

      if (run.status !== "queued") {
        return "not_queued" as const;
      }

      const limit = MAX_CONCURRENT_RUNS[run.harness];

      const busyRuns = await ctx.db
        .select({ id: triageRuns.id })
        .from(triageRuns)
        .where(
          and(
            eq(triageRuns.harness, run.harness),
            inArray(triageRuns.status, ["running", "cancelling"])
          )
        )
        .limit(limit);

      if (busyRuns.length >= limit) {
        return "at_capacity" as const;
      }

      const now = Date.now();

      await patchRun(ctx.db, input.runId, {
        startedAt: now,
        status: "running",
      });
      await setAgentTicketStatus(ctx.db, run.ticketId, "triaging", now);

      return "claimed" as const;
    }),

  completeStage: publicMutationProcedure
    .input(capabilityInput.extend({ stage: triageStageSchema }))
    .mutation(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      const stages = stagesForRun(run);
      const current = stages[input.stage];

      if (current.status === "succeeded") {
        return null;
      }

      if (run.status !== "running" || current.status !== "running") {
        throw new Error(
          `Cannot complete ${input.stage} from ${current.status}`
        );
      }

      await patchRun(ctx.db, input.runId, {
        stages: {
          ...stages,
          [input.stage]: {
            ...current,
            finishedAt: Date.now(),
            status: "succeeded",
          },
        },
      });

      return null;
    }),

  finalizeCancellation: authedMutationProcedure
    .input(z.object({ runId: runIdSchema }))
    .mutation(async ({ ctx, input }) => {
      const run = await getTriageRun(ctx.db, input.runId);

      if (!run) {
        return { done: true as const };
      }

      if (run.status !== "cancelling") {
        throw new Error(`Run is ${run.status}, expected cancelling`);
      }

      await deleteRunArtifacts(ctx.db, [input.runId]);
      await ctx.db
        .delete(harnessFeedback)
        .where(eq(harnessFeedback.runId, input.runId));
      await releaseRunLeases(ctx.db, [input.runId]);

      const ticket = await getTicket(ctx.db, run.ticketId);

      if (ticket?.latestRunId === input.runId) {
        await ctx.db
          .update(tickets)
          .set({
            latestHarness: null,
            latestRunId: null,
            status: "open",
            statusChangedAt: Date.now(),
            statusSource: "agent",
          })
          .where(eq(tickets.id, run.ticketId));
      }

      await ctx.db.delete(triageRuns).where(eq(triageRuns.id, input.runId));

      return { done: true as const };
    }),

  finalizeGated: publicMutationProcedure
    .input(capabilityInput)
    .mutation(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      const stages = stagesForRun(run);

      if (run.status === "succeeded") {
        return null;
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

      await patchRun(ctx.db, input.runId, {
        finishedAt: now,
        stages: {
          ...stages,
          triage: { finishedAt: now, status: "skipped" },
        },
        status: "succeeded",
      });
      await setAgentTicketStatus(ctx.db, run.ticketId, "needsHuman", now);

      return null;
    }),

  finalizeTriage: publicMutationProcedure
    .input(capabilityInput)
    .mutation(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      const stages = stagesForRun(run);

      if (run.status === "succeeded") {
        return null;
      }

      if (
        run.status !== "running" ||
        stages.triage.status !== "succeeded" ||
        !run.result
      ) {
        throw new Error("The triage stage has not completed with a result");
      }

      const now = Date.now();

      await patchRun(ctx.db, input.runId, {
        finishedAt: now,
        status: "succeeded",
      });
      await setAgentTicketStatus(
        ctx.db,
        run.ticketId,
        run.result.overallVerdict,
        now
      );

      return null;
    }),

  generateUploadUrl: publicMutationProcedure
    .input(capabilityInput)
    .mutation(async ({ ctx, input }) => {
      await requireRunCapability(ctx.db, input.runId, input.workflowToken);

      return generateUploadUrl();
    }),

  get: authedProcedure
    .input(z.object({ runId: runIdSchema }))
    .query(async ({ ctx, input }) => {
      const run = await getTriageRun(ctx.db, input.runId);

      return run ? triageRunView(run) : null;
    }),

  getWorkflowData: publicProcedure
    .input(capabilityInput)
    .query(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      return {
        result: run.result ?? null,
        status: run.status,
        verifierVerdict: run.verifierVerdict ?? null,
      };
    }),

  getWorkflowStatus: publicProcedure
    .input(capabilityInput)
    .query(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      return { status: run.status };
    }),

  reportFailure: publicMutationProcedure
    .input(
      capabilityInput.extend({
        error: z.string(),
        stage: triageStageSchema.optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      if (run.status !== "queued" && run.status !== "running") {
        return null;
      }

      const stages = stagesForRun(run);

      const stage =
        input.stage ??
        (stages.verifier.status === "running" ? "verifier" : "triage");

      const now = Date.now();

      const nextStages: RunStages = {
        ...stages,
        [stage]: {
          ...stages[stage],
          error: input.error,
          finishedAt: now,
          status: "failed",
        },
      };

      if (stage === "verifier" && stages.triage.status === "pending") {
        nextStages.triage = { finishedAt: now, status: "skipped" };
      }

      await patchRun(ctx.db, input.runId, {
        error: input.error,
        finishedAt: now,
        stages: nextStages,
        status: "failed",
      });
      await setAgentTicketStatus(ctx.db, run.ticketId, "failed", now);

      return null;
    }),

  reportHarnessFeedback: publicMutationProcedure
    .input(
      capabilityInput.extend({
        category: harnessFeedbackCategorySchema,
        detail: z.string(),
        stage: triageStageSchema.optional(),
        summary: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      const [feedback] = await ctx.db
        .insert(harnessFeedback)
        .values({
          category: input.category,
          detail: input.detail,
          runId: input.runId,
          stage: input.stage ?? null,
          summary: input.summary,
          ticketId: run.ticketId,
        })
        .returning({ id: harnessFeedback.id });

      if (!feedback) {
        throw new Error("Could not record harness feedback");
      }

      return feedback.id;
    }),

  reportResult: publicMutationProcedure
    .input(capabilityInput.extend({ result: runResultSchema }))
    .mutation(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      if (run.result) {
        return null;
      }

      if (run.status !== "running") {
        throw new Error(`Run is ${run.status}, expected running`);
      }

      await patchRun(ctx.db, input.runId, { result: input.result });

      return null;
    }),

  reportVerifierVerdict: publicMutationProcedure
    .input(capabilityInput.extend({ verdict: verifierVerdictSchema }))
    .mutation(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      const stages = stagesForRun(run);

      if (run.verifierVerdict) {
        return null;
      }

      if (run.status !== "running" || stages.verifier.status !== "running") {
        throw new Error("The verifier stage is not running");
      }

      if ("rubricVersion" in input.verdict) {
        const ticket = await getTicket(ctx.db, run.ticketId);

        if (!ticket) {
          throw new Error("Ticket not found");
        }

        validateGradedVerifierVerdict(input.verdict, ticket.jiraKey);
      }

      await patchRun(ctx.db, input.runId, { verifierVerdict: input.verdict });

      return null;
    }),

  requestCancellation: authedMutationProcedure
    .input(z.object({ runId: runIdSchema }))
    .mutation(async ({ ctx, input }) => {
      const run = await getTriageRun(ctx.db, input.runId);

      if (!run) {
        return { status: "already_deleted" as const };
      }

      if (run.status === "succeeded" || run.status === "failed") {
        return { status: "finished" as const };
      }

      if (run.status === "queued" || run.status === "running") {
        await patchRun(ctx.db, input.runId, { status: "cancelling" });
      }

      return {
        externalSandboxName: run.externalSandboxName ?? null,
        started: run.startedAt !== null,
        status: "claimed" as const,
        workflowRunId: run.workflowRunId ?? null,
      };
    }),

  start: authedMutationProcedure
    .input(
      z.object({
        harness: executionHarnessProviderSchema,
        rerunNote: z.string().optional(),
        skipVerifier: z.boolean().optional(),
        ticketId: z.uuid(),
        ticketSnapshot: ticketSnapshotSchema,
        workflowCapabilityHash: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const startedByUserId = ctx.user.id;
      const ticket = await getTicket(ctx.db, input.ticketId);

      if (!ticket) {
        throw new Error("Ticket not found");
      }

      await requireHarnessEnabled(ctx.db, input.harness);

      const existingRuns = await ctx.db
        .select({ id: triageRuns.id, status: triageRuns.status })
        .from(triageRuns)
        .where(eq(triageRuns.ticketId, input.ticketId))
        .orderBy(desc(triageRuns.createdAt));

      if (existingRuns.some((run) => isActiveRunStatus(run.status))) {
        throw new Error("This ticket already has an active run");
      }

      const rerunNote = input.rerunNote?.trim();

      if (existingRuns.length === 0 && input.skipVerifier) {
        throw new Error("The verifier can only be skipped on a rerun");
      }

      const [run] = await ctx.db
        .insert(triageRuns)
        .values({
          harness: input.harness,
          rerunNote: rerunNote ?? null,
          skipVerifier: input.skipVerifier ?? false,
          stages: {
            triage: { status: "pending" },
            verifier: {
              status: input.skipVerifier ? "skipped" : "pending",
            },
          },
          startedByUserId,
          status: "queued",
          ticketId: input.ticketId,
          ticketSnapshot: input.ticketSnapshot,
          workflowCapabilityHash: input.workflowCapabilityHash,
        })
        .returning({ id: triageRuns.id });

      if (!run) {
        throw new Error("Could not start run");
      }

      await ctx.db
        .update(tickets)
        .set({
          latestHarness: input.harness,
          latestRunId: run.id,
          participantUserIds: recordParticipantUserId(
            ticket.participantUserIds,
            startedByUserId
          ),
          status: "queued",
          statusChangedAt: Date.now(),
          statusSource: "agent",
        })
        .where(eq(tickets.id, input.ticketId));

      return run.id;
    }),

  startStage: publicMutationProcedure
    .input(capabilityInput.extend({ stage: triageStageSchema }))
    .mutation(async ({ ctx, input }) => {
      const run = await requireRunCapability(
        ctx.db,
        input.runId,
        input.workflowToken
      );

      const stages = stagesForRun(run);
      const current = stages[input.stage];

      if (current.status === "running") {
        return null;
      }

      if (run.status !== "running" || current.status !== "pending") {
        throw new Error(`Cannot start ${input.stage} from ${current.status}`);
      }

      await patchRun(ctx.db, input.runId, {
        stages: {
          ...stages,
          [input.stage]: { startedAt: Date.now(), status: "running" },
        },
      });

      return null;
    }),

  watch: authedProcedure
    .input(z.object({ runId: z.string() }))
    .query(async ({ ctx, input }) => {
      const parsedRunId = runIdSchema.safeParse(input.runId);

      if (!parsedRunId.success) {
        return null;
      }

      const run = await getTriageRun(ctx.db, parsedRunId.data);

      if (!run) {
        return null;
      }

      const [ticket, ticketRuns] = await Promise.all([
        getTicket(ctx.db, run.ticketId),
        ctx.db
          .select({ id: triageRuns.id })
          .from(triageRuns)
          .where(eq(triageRuns.ticketId, run.ticketId))
          .orderBy(asc(triageRuns.createdAt), asc(triageRuns.id)),
      ]);

      return {
        run: triageRunSummaryView(run),
        runNumber:
          ticketRuns.findIndex((ticketRun) => ticketRun.id === run.id) + 1,
        ticket: ticket
          ? {
              id: ticket.id,
              jiraKey: ticket.jiraKey,
              jiraUrl: ticket.jiraUrl,
              status: ticket.status,
              summary: ticket.summary,
            }
          : null,
      };
    }),
});
