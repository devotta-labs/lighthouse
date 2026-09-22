import { and, asc, desc, eq, inArray, lt } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "../../db/client";
import type { WorkbenchRun, WorkbenchTurn } from "../../db/schema";
import {
  artifacts,
  databases,
  workbenchMessages,
  workbenchRuns,
  workbenchTurns,
} from "../../db/schema";
import { resumeSessionStateSchema } from "../../resume-state";
import { executionHarnessProviderSchema } from "../../schemas";
import {
  authUserNames,
  requireWorkbenchTurnCapability,
} from "../../server/auth-helpers";
import { ARTIFACT_LIMIT, safeArtifact } from "../../server/workbench/artifacts";
import {
  consumeUploads,
  deleteTurnAttachments,
  finalizeUpload,
  reserveAttachmentUpload,
} from "../../server/workbench/attachments";
import {
  cancelIdleStop,
  firstQueuedTurn,
  firstTurnWithStatus,
  nextTurnIndex,
  prepareNextTurn,
  promoteNextTurn,
  TURN_LIMIT,
  transitionToIdle,
} from "../../server/workbench/turn-state";
import { deleteFiles, fileUrl } from "../../storage";
import { WORKBENCH_LIMITS } from "../../workbench";
import {
  adminMutationProcedure,
  adminProcedure,
  publicMutationProcedure,
  publicProcedure,
  router,
} from "../init";
import {
  harnessDisabledError,
  requireHarnessEnabled,
} from "./harness-settings";

const RUN_LIST_LIMIT = 100;

const TRANSCRIPT_MESSAGE_BYTES = 900 * 1024;

const RUN_NAME_CHARACTERS = 120;

const ERROR_CHARACTERS = 4000;

const idSchema = z.uuid();

const turnCapabilityInput = z.object({
  turnId: z.uuid(),
  workflowToken: z.string(),
});

const nextCapabilityInput = {
  nextWorkflowCapabilityHash: z.string(),
  nextWorkflowCapabilityToken: z.string(),
};

const attachmentUploadIdsInput = z.array(z.uuid()).optional();

const validatePrompt = (rawPrompt: string): string => {
  const prompt = rawPrompt.trim();

  if (!prompt) {
    throw new Error("Prompt is required");
  }

  if (prompt.length > WORKBENCH_LIMITS.promptCharacters) {
    throw new Error(
      `Prompt must be ${WORKBENCH_LIMITS.promptCharacters} characters or fewer`
    );
  }

  return prompt;
};

const safeRun = (run: WorkbenchRun, startedByName: string) => ({
  createdAt: run.createdAt,
  databaseId: run.databaseId ?? undefined,
  databaseName: run.databaseName ?? undefined,
  harness: run.harness,
  id: run.id,
  lastTurnFinishedAt: run.lastTurnFinishedAt ?? undefined,
  name: run.name ?? undefined,
  prompt: run.prompt,
  sharedInstances: run.sharedInstances,
  startedByName,
  startedByUserId: run.startedByUserId,
  status: run.status,
});

const safeTurn = (turn: WorkbenchTurn) => ({
  attachments: turn.attachments.map(({ fileName, uploadId }) => ({
    fileName,
    uploadId,
  })),
  createdAt: turn.createdAt,
  error: turn.error ?? undefined,
  finalResponse: turn.finalResponse ?? undefined,
  finishedAt: turn.finishedAt ?? undefined,
  hasTranscript: turn.hasTranscript,
  id: turn.id,
  index: turn.index,
  prompt: turn.prompt,
  runId: turn.runId,
  startedAt: turn.startedAt,
  status: turn.status,
  workflowRunId: turn.workflowRunId ?? undefined,
});

const memberNamesForRuns = async (
  db: Db,
  runs: readonly WorkbenchRun[]
): Promise<Map<string, string>> =>
  await authUserNames(
    db,
    runs.flatMap((run) => (run.startedByName ? [] : [run.startedByUserId]))
  );

const startedByNameFor = (run: WorkbenchRun, names: Map<string, string>) =>
  run.startedByName ?? names.get(run.startedByUserId) ?? "Unknown member";

const getRun = async (db: Db, runId: string) => {
  const [run] = await db
    .select()
    .from(workbenchRuns)
    .where(eq(workbenchRuns.id, runId))
    .limit(1);

  return run ?? null;
};

const getTurn = async (db: Db, turnId: string) => {
  const [turn] = await db
    .select()
    .from(workbenchTurns)
    .where(eq(workbenchTurns.id, turnId))
    .limit(1);

  return turn ?? null;
};

const previousFinishedTurn = async (db: Db, runId: string, index: number) => {
  const [turn] = await db
    .select()
    .from(workbenchTurns)
    .where(
      and(
        eq(workbenchTurns.runId, runId),
        eq(workbenchTurns.status, "finished"),
        lt(workbenchTurns.index, index)
      )
    )
    .orderBy(desc(workbenchTurns.index))
    .limit(1);

  return turn ?? null;
};

const persistTurnTranscript = async (
  db: Db,
  turn: WorkbenchTurn,
  transcriptMessages: unknown[] | undefined
): Promise<boolean> => {
  const canPersist =
    transcriptMessages !== undefined &&
    transcriptMessages.length <= WORKBENCH_LIMITS.transcriptMessages &&
    transcriptMessages.every(
      (message) =>
        new TextEncoder().encode(JSON.stringify(message)).byteLength <=
        TRANSCRIPT_MESSAGE_BYTES
    );

  if (!canPersist) {
    return false;
  }

  await db
    .delete(workbenchMessages)
    .where(eq(workbenchMessages.turnId, turn.id));

  if (transcriptMessages.length > 0) {
    await db.insert(workbenchMessages).values(
      transcriptMessages.map((message, index) => ({
        index,
        message,
        runId: turn.runId,
        turnId: turn.id,
      }))
    );
  }

  return true;
};

export const workbenchRunsRouter = router({
  activateNextQueuedTurn: adminMutationProcedure
    .input(
      z.object({
        runId: z.uuid(),
        workflowCapabilityHash: z.string(),
        workflowCapabilityToken: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const run = await getRun(ctx.db, input.runId);

      if (!run) {
        return { state: "missing" as const };
      }

      const disabledError = await harnessDisabledError(ctx.db, run.harness);

      if (disabledError) {
        return { error: disabledError, state: "disabled" as const };
      }

      if (run.cleanupKind === "stop") {
        return { state: "cleanup" as const };
      }

      if (run.status !== "idle") {
        return { state: "unavailable" as const };
      }

      const next = await firstQueuedTurn(ctx.db, input.runId);

      if (!next) {
        return { state: "empty" as const };
      }

      await cancelIdleStop(ctx.db, run);

      const turnId = await prepareNextTurn(
        ctx.db,
        run,
        input.workflowCapabilityHash,
        input.workflowCapabilityToken,
        Date.now()
      );

      return turnId
        ? { state: "started" as const, turnId }
        : { state: "empty" as const };
    }),

  artifactsForRun: adminProcedure
    .input(z.object({ runId: z.string() }))
    .query(async ({ ctx, input }) => {
      if (!idSchema.safeParse(input.runId).success) {
        return [];
      }

      const rows = await ctx.db
        .select()
        .from(artifacts)
        .where(eq(artifacts.workbenchRunId, input.runId))
        .orderBy(desc(artifacts.createdAt))
        .limit(ARTIFACT_LIMIT);

      return rows.map(safeArtifact);
    }),

  attachWorkflow: publicMutationProcedure
    .input(turnCapabilityInput.extend({ workflowRunId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const turn = await requireWorkbenchTurnCapability(
        ctx.db,
        input.turnId,
        input.workflowToken
      );

      if (turn.status !== "queued" && turn.status !== "running") {
        throw new Error("Cannot attach a workflow to an inactive turn");
      }

      if (turn.workflowRunId && turn.workflowRunId !== input.workflowRunId) {
        throw new Error(
          "A different workflow is already attached to this turn"
        );
      }

      await ctx.db
        .update(workbenchTurns)
        .set({ workflowRunId: input.workflowRunId })
        .where(eq(workbenchTurns.id, input.turnId));

      return null;
    }),

  cancelCurrentTurn: adminMutationProcedure
    .input(z.object({ runId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const run = await getRun(ctx.db, input.runId);

      if (!run) {
        throw new Error("Run not found");
      }

      if (run.status !== "running") {
        throw new Error("Run is not running");
      }

      const current = await firstTurnWithStatus(ctx.db, run.id, "running");

      if (!current) {
        throw new Error("Running turn not found");
      }

      const previousFinished = await previousFinishedTurn(
        ctx.db,
        run.id,
        current.index
      );

      const now = Date.now();
      await ctx.db
        .update(workbenchTurns)
        .set({ finishedAt: now, status: "cancelled" })
        .where(eq(workbenchTurns.id, current.id));
      await transitionToIdle(ctx.db, run, now);

      return {
        canResume:
          previousFinished?.resumeFrom !== null &&
          previousFinished?.resumeFrom !== undefined,
        harness: run.harness,
        workflowRunId: current.workflowRunId ?? undefined,
      };
    }),

  claimTurn: publicMutationProcedure
    .input(turnCapabilityInput)
    .mutation(async ({ ctx, input }) => {
      const turn = await requireWorkbenchTurnCapability(
        ctx.db,
        input.turnId,
        input.workflowToken
      );

      const run = await getRun(ctx.db, turn.runId);

      if (!run) {
        return "not_queued" as const;
      }

      if (turn.status === "running" && run.status === "running") {
        return "claimed" as const;
      }

      if (
        turn.status !== "queued" ||
        (run.status !== "queued" && run.status !== "idle") ||
        run.cleanupKind
      ) {
        return turn.status === "queued"
          ? ("at_capacity" as const)
          : ("not_queued" as const);
      }

      await ctx.db
        .update(workbenchTurns)
        .set({ startedAt: Date.now(), status: "running" })
        .where(eq(workbenchTurns.id, turn.id));
      await ctx.db
        .update(workbenchRuns)
        .set({ status: "running" })
        .where(eq(workbenchRuns.id, run.id));

      return "claimed" as const;
    }),

  completeTurn: publicMutationProcedure
    .input(
      turnCapabilityInput.extend({
        ...nextCapabilityInput,
        resumeFrom: z.unknown(),
        transcript: z
          .object({
            finalResponse: z.string().optional(),
            messages: z.array(z.unknown()).optional(),
          })
          .optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const turn = await requireWorkbenchTurnCapability(
        ctx.db,
        input.turnId,
        input.workflowToken
      );

      const run = await getRun(ctx.db, turn.runId);

      if (!run) {
        throw new Error("Run not found");
      }

      if (turn.status === "cancelled") {
        return { completed: false, nextTurnId: null, nextWorkflowToken: null };
      }

      if (turn.status === "finished") {
        const active = await firstTurnWithStatus(ctx.db, run.id, "running");

        return {
          completed: true,
          nextTurnId: active?.id ?? null,
          nextWorkflowToken: active?.workflowCapabilityToken ?? null,
        };
      }

      if (turn.status !== "running" || run.status !== "running") {
        throw new Error("Turn is not running");
      }

      const now = Date.now();
      const finalResponse = input.transcript?.finalResponse;
      const transcriptMessages = input.transcript?.messages;

      const canPersist = await persistTurnTranscript(
        ctx.db,
        turn,
        transcriptMessages
      );

      const turnPatch: Partial<typeof workbenchTurns.$inferInsert> = {
        finishedAt: now,
        resumeFrom: resumeSessionStateSchema.parse(input.resumeFrom),
        status: "finished",
      };

      if (canPersist) {
        turnPatch.hasTranscript = (transcriptMessages?.length ?? 0) > 0;
      }

      if (finalResponse !== undefined) {
        turnPatch.finalResponse = finalResponse.slice(
          0,
          WORKBENCH_LIMITS.finalResponseCharacters
        );
      }

      await ctx.db
        .update(workbenchTurns)
        .set(turnPatch)
        .where(eq(workbenchTurns.id, turn.id));

      const nextTurnId = await promoteNextTurn(
        ctx.db,
        run,
        input.nextWorkflowCapabilityHash,
        input.nextWorkflowCapabilityToken,
        now
      );

      return {
        completed: true,
        nextTurnId,
        nextWorkflowToken: nextTurnId
          ? input.nextWorkflowCapabilityToken
          : null,
      };
    }),

  create: adminMutationProcedure
    .input(
      z.object({
        attachmentUploadIds: attachmentUploadIdsInput,
        databaseId: z.uuid().optional(),
        harness: executionHarnessProviderSchema,
        prompt: z.string(),
        workflowCapabilityHash: z.string(),
        workflowCapabilityToken: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await requireHarnessEnabled(ctx.db, input.harness);
      const prompt = validatePrompt(input.prompt);

      const [database] = input.databaseId
        ? await ctx.db
            .select()
            .from(databases)
            .where(eq(databases.id, input.databaseId))
            .limit(1)
        : [];

      if (input.databaseId && !database) {
        throw new Error("Database not found");
      }

      const attachments = await consumeUploads(
        ctx.db,
        ctx.user.id,
        input.attachmentUploadIds ?? []
      );

      const [run] = await ctx.db
        .insert(workbenchRuns)
        .values({
          databaseId: database?.id,
          databaseName: database?.name,
          dumpUrl: database?.dumpUrl,
          harness: input.harness,
          prompt,
          startedByName: ctx.user.name,
          startedByUserId: ctx.user.id,
          status: "queued",
        })
        .returning({ id: workbenchRuns.id });

      if (!run) {
        throw new Error("Could not create run");
      }

      const [turn] = await ctx.db
        .insert(workbenchTurns)
        .values({
          attachments,
          hasTranscript: false,
          index: 1,
          prompt,
          runId: run.id,
          startedAt: Date.now(),
          status: "queued",
          workflowCapabilityHash: input.workflowCapabilityHash,
          workflowCapabilityToken: input.workflowCapabilityToken,
        })
        .returning({ id: workbenchTurns.id });

      if (!turn) {
        throw new Error("Could not create turn");
      }

      return { runId: run.id, turnId: turn.id };
    }),

  end: adminMutationProcedure
    .input(z.object({ runId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const run = await getRun(ctx.db, input.runId);

      if (!run) {
        throw new Error("Run not found");
      }

      if (run.status === "ended") {
        return { harness: run.harness, workflowRunIds: [] };
      }

      await cancelIdleStop(ctx.db, run);

      const turns = await ctx.db
        .select()
        .from(workbenchTurns)
        .where(eq(workbenchTurns.runId, run.id))
        .orderBy(asc(workbenchTurns.index))
        .limit(TURN_LIMIT);

      const workflowRunIds: string[] = [];
      const now = Date.now();

      const runningTurnIds: string[] = [];
      const queuedTurns: WorkbenchTurn[] = [];

      for (const turn of turns) {
        if (turn.workflowRunId) {
          workflowRunIds.push(turn.workflowRunId);
        }

        if (turn.status === "running") {
          runningTurnIds.push(turn.id);
        } else if (turn.status === "queued") {
          queuedTurns.push(turn);
        }
      }

      if (runningTurnIds.length > 0) {
        await ctx.db
          .update(workbenchTurns)
          .set({ finishedAt: now, status: "cancelled" })
          .where(inArray(workbenchTurns.id, runningTurnIds));
      }

      if (queuedTurns.length > 0) {
        await deleteTurnAttachments(ctx.db, {
          attachments: queuedTurns.flatMap((turn) => turn.attachments),
        });
        await ctx.db.delete(workbenchTurns).where(
          inArray(
            workbenchTurns.id,
            queuedTurns.map((turn) => turn.id)
          )
        );
      }

      await ctx.db
        .update(workbenchRuns)
        .set({
          cleanupError: null,
          cleanupKind: "delete",
          cleanupStartedAt: now,
          idleStopJobId: null,
          lastTurnFinishedAt: now,
          status: "ended",
        })
        .where(eq(workbenchRuns.id, run.id));

      return { harness: run.harness, workflowRunIds };
    }),

  enqueue: adminMutationProcedure
    .input(
      z.object({
        attachmentUploadIds: attachmentUploadIdsInput,
        prompt: z.string(),
        runId: z.uuid(),
        workflowCapabilityHash: z.string(),
        workflowCapabilityToken: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const run = await getRun(ctx.db, input.runId);

      if (!run) {
        throw new Error("Run not found");
      }

      await requireHarnessEnabled(ctx.db, run.harness);

      if (run.status === "ended" || run.status === "failed") {
        throw new Error("This run cannot accept another turn");
      }

      if (run.cleanupKind === "delete") {
        throw new Error("This run is being deleted");
      }

      const prompt = validatePrompt(input.prompt);

      const attachments = await consumeUploads(
        ctx.db,
        ctx.user.id,
        input.attachmentUploadIds ?? []
      );

      const index = await nextTurnIndex(ctx.db, input.runId);

      const [turn] = await ctx.db
        .insert(workbenchTurns)
        .values({
          attachments,
          hasTranscript: false,
          index,
          prompt,
          runId: input.runId,
          startedAt: Date.now(),
          status: "queued",
        })
        .returning({ id: workbenchTurns.id });

      if (!turn) {
        throw new Error("Could not create turn");
      }

      if (run.status !== "idle") {
        return { startedTurnId: null, turnId: turn.id };
      }

      const next = await firstQueuedTurn(ctx.db, input.runId);

      if (!next) {
        throw new Error("Queued turn not found");
      }

      if (run.cleanupKind === "stop") {
        await ctx.db
          .update(workbenchTurns)
          .set({
            workflowCapabilityHash: input.workflowCapabilityHash,
            workflowCapabilityToken: input.workflowCapabilityToken,
          })
          .where(eq(workbenchTurns.id, next.id));

        return { startedTurnId: next.id, turnId: turn.id };
      }

      await cancelIdleStop(ctx.db, run);

      const startedTurnId = await prepareNextTurn(
        ctx.db,
        run,
        input.workflowCapabilityHash,
        input.workflowCapabilityToken,
        Date.now()
      );

      return { startedTurnId, turnId: turn.id };
    }),

  failTurn: publicMutationProcedure
    .input(
      turnCapabilityInput.extend({
        ...nextCapabilityInput,
        error: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const turn = await requireWorkbenchTurnCapability(
        ctx.db,
        input.turnId,
        input.workflowToken
      );

      const run = await getRun(ctx.db, turn.runId);

      if (!run) {
        return { failed: false, nextTurnId: null, nextWorkflowToken: null };
      }

      if (turn.status === "failed") {
        const running = await firstTurnWithStatus(ctx.db, run.id, "running");
        const active = running ?? (await firstQueuedTurn(ctx.db, run.id));

        return {
          failed: true,
          nextTurnId: active?.workflowCapabilityToken ? active.id : null,
          nextWorkflowToken: active?.workflowCapabilityToken ?? null,
        };
      }

      if (turn.status !== "queued" && turn.status !== "running") {
        return { failed: false, nextTurnId: null, nextWorkflowToken: null };
      }

      const wasQueued = turn.status === "queued";
      const now = Date.now();
      await ctx.db
        .update(workbenchTurns)
        .set({
          error: input.error.slice(0, ERROR_CHARACTERS),
          finishedAt: now,
          status: "failed",
        })
        .where(eq(workbenchTurns.id, turn.id));

      const nextTurnId = await (wasQueued ? prepareNextTurn : promoteNextTurn)(
        ctx.db,
        run,
        input.nextWorkflowCapabilityHash,
        input.nextWorkflowCapabilityToken,
        now
      );

      return {
        failed: true,
        nextTurnId,
        nextWorkflowToken: nextTurnId
          ? input.nextWorkflowCapabilityToken
          : null,
      };
    }),

  finalizeAttachmentUpload: adminMutationProcedure
    .input(z.object({ storageId: z.uuid(), uploadId: z.uuid() }))
    .mutation(
      async ({ ctx, input }) => await finalizeUpload(ctx.db, ctx.user.id, input)
    ),

  finishDeleteCleanup: adminMutationProcedure
    .input(z.object({ error: z.string().optional(), runId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const run = await getRun(ctx.db, input.runId);

      if (run?.cleanupKind !== "delete") {
        return null;
      }

      await ctx.db
        .update(workbenchRuns)
        .set(
          input.error
            ? { cleanupError: input.error.slice(0, ERROR_CHARACTERS) }
            : { cleanupError: null, cleanupKind: null, cleanupStartedAt: null }
        )
        .where(eq(workbenchRuns.id, input.runId));

      return null;
    }),

  generateAttachmentUploadUrl: adminMutationProcedure
    .input(
      z.object({
        contentType: z.string(),
        fileName: z.string(),
        size: z.number(),
      })
    )
    .mutation(
      async ({ ctx, input }) =>
        await reserveAttachmentUpload(ctx.db, ctx.user.id, input)
    ),

  get: adminProcedure
    .input(z.object({ runId: z.string() }))
    .query(async ({ ctx, input }) => {
      if (!idSchema.safeParse(input.runId).success) {
        return null;
      }

      const run = await getRun(ctx.db, input.runId);

      if (!run) {
        return null;
      }

      const [turnsDescending, names] = await Promise.all([
        ctx.db
          .select()
          .from(workbenchTurns)
          .where(eq(workbenchTurns.runId, run.id))
          .orderBy(desc(workbenchTurns.index))
          .limit(TURN_LIMIT),
        memberNamesForRuns(ctx.db, [run]),
      ]);

      return {
        run: safeRun(run, startedByNameFor(run, names)),
        turns: turnsDescending.toReversed().map(safeTurn),
      };
    }),

  list: adminProcedure.query(async ({ ctx }) => {
    const runs = await ctx.db
      .select()
      .from(workbenchRuns)
      .orderBy(desc(workbenchRuns.createdAt))
      .limit(RUN_LIST_LIMIT);

    const names = await memberNamesForRuns(ctx.db, runs);

    return {
      currentUserId: ctx.user.id,
      runs: runs.map((run) => safeRun(run, startedByNameFor(run, names))),
    };
  }),

  remove: adminMutationProcedure
    .input(z.object({ runId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const run = await getRun(ctx.db, input.runId);

      if (!run) {
        return null;
      }

      if (run.cleanupKind) {
        throw new Error("Sandbox cleanup has not completed");
      }

      if (run.status !== "ended" && run.status !== "failed") {
        throw new Error("End the run before deleting it");
      }

      const [turns, artifactRows] = await Promise.all([
        ctx.db
          .select({ attachments: workbenchTurns.attachments })
          .from(workbenchTurns)
          .where(eq(workbenchTurns.runId, run.id)),
        ctx.db
          .select({ storageId: artifacts.storageId })
          .from(artifacts)
          .where(eq(artifacts.workbenchRunId, run.id)),
      ]);

      await deleteTurnAttachments(ctx.db, {
        attachments: turns.flatMap((turn) => turn.attachments),
      });
      await deleteFiles(
        ctx.db,
        artifactRows.map((artifact) => artifact.storageId)
      );
      await ctx.db.delete(workbenchRuns).where(eq(workbenchRuns.id, run.id));

      return null;
    }),

  removeQueuedTurn: adminMutationProcedure
    .input(z.object({ turnId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const turn = await getTurn(ctx.db, input.turnId);

      if (!turn) {
        return null;
      }

      if (turn.status !== "queued") {
        throw new Error("Only queued turns can be removed");
      }

      if (turn.workflowCapabilityHash) {
        throw new Error("End the run to remove the active queued turn");
      }

      await deleteTurnAttachments(ctx.db, turn);
      await ctx.db
        .delete(workbenchTurns)
        .where(eq(workbenchTurns.id, input.turnId));

      return null;
    }),

  rename: adminMutationProcedure
    .input(z.object({ name: z.string(), runId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      if (!(await getRun(ctx.db, input.runId))) {
        throw new Error("Run not found");
      }

      const name = input.name.trim();

      if (!name) {
        throw new Error("Run name is required");
      }

      if (name.length > RUN_NAME_CHARACTERS) {
        throw new Error("Run name must be 120 characters or fewer");
      }

      await ctx.db
        .update(workbenchRuns)
        .set({ name })
        .where(eq(workbenchRuns.id, input.runId));

      return null;
    }),

  streamInfo: adminProcedure
    .input(z.object({ turnId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      const turn = await getTurn(ctx.db, input.turnId);

      if (!turn?.workflowRunId) {
        return null;
      }

      return { index: turn.index, workflowRunId: turn.workflowRunId };
    }),

  transcript: adminProcedure
    .input(z.object({ turnId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      const messages = await ctx.db
        .select({ message: workbenchMessages.message })
        .from(workbenchMessages)
        .where(eq(workbenchMessages.turnId, input.turnId))
        .orderBy(asc(workbenchMessages.index))
        .limit(WORKBENCH_LIMITS.transcriptMessages);

      return messages.length === 0
        ? null
        : messages.map((message) => message.message);
    }),

  turnLaunchState: publicProcedure
    .input(turnCapabilityInput)
    .query(async ({ ctx, input }) => {
      const turn = await requireWorkbenchTurnCapability(
        ctx.db,
        input.turnId,
        input.workflowToken
      );

      return {
        status: turn.status,
        workflowRunId: turn.workflowRunId ?? undefined,
      };
    }),

  turnStatus: publicProcedure
    .input(turnCapabilityInput)
    .query(async ({ ctx, input }) => {
      const turn = await getTurn(ctx.db, input.turnId);

      if (!turn) {
        return "deleted" as const;
      }

      await requireWorkbenchTurnCapability(
        ctx.db,
        input.turnId,
        input.workflowToken
      );

      return turn.status;
    }),

  workflowData: publicProcedure
    .input(turnCapabilityInput)
    .query(async ({ ctx, input }) => {
      const turn = await requireWorkbenchTurnCapability(
        ctx.db,
        input.turnId,
        input.workflowToken
      );

      const run = await getRun(ctx.db, turn.runId);

      if (!run) {
        throw new Error("Run not found");
      }

      const previousFinished = await previousFinishedTurn(
        ctx.db,
        run.id,
        turn.index
      );

      return {
        resumeFrom: resumeSessionStateSchema
          .optional()
          .parse(previousFinished?.resumeFrom ?? undefined),
        run: {
          databaseName: run.databaseName ?? undefined,
          dumpUrl: run.dumpUrl ?? undefined,
          harness: run.harness,
        },
        turn: {
          attachments: turn.attachments.map((attachment) => ({
            fileName: attachment.fileName,
            url: fileUrl(attachment.storageId),
          })),
          index: turn.index,
          prompt: turn.prompt,
          status: turn.status,
        },
      };
    }),
});
