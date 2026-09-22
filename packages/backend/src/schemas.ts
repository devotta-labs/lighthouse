import { z } from "zod";

export const TICKET_STATUSES = [
  "open",
  "queued",
  "triaging",
  "reproduced",
  "notReproducible",
  "needsHuman",
  "failed",
  "closed",
] as const;

export const ticketStatusSchema = z.enum(TICKET_STATUSES);

export type TicketStatus = z.infer<typeof ticketStatusSchema>;

export const STATUS_SOURCES = ["agent", "human"] as const;

export const RUN_STATUSES = [
  "queued",
  "running",
  "cancelling",
  "succeeded",
  "failed",
] as const;

export type RunStatus = (typeof RUN_STATUSES)[number];

export const EXECUTION_HARNESS_PROVIDERS = ["claude-code", "codex"] as const;

export const executionHarnessProviderSchema = z.enum(
  EXECUTION_HARNESS_PROVIDERS
);

export type ExecutionHarnessProvider = z.infer<
  typeof executionHarnessProviderSchema
>;

export const WORKBENCH_RUN_STATUSES = [
  "queued",
  "running",
  "idle",
  "ended",
  "failed",
] as const;

export type WorkbenchRunStatus = (typeof WORKBENCH_RUN_STATUSES)[number];

export const WORKBENCH_TURN_STATUSES = [
  "queued",
  "running",
  "finished",
  "cancelled",
  "failed",
] as const;

export type WorkbenchTurnStatus = (typeof WORKBENCH_TURN_STATUSES)[number];

export const WORKBENCH_CLEANUP_KINDS = ["stop", "delete"] as const;

export const WORKBENCH_UPLOAD_STATUSES = [
  "pending",
  "ready",
  "consumed",
] as const;

export const overallVerdictSchema = z.enum([
  "reproduced",
  "notReproducible",
  "needsHuman",
]);

export const checkVerdictSchema = z.enum([
  "reproduced",
  "notReproduced",
  "skipped",
]);

export const HARNESS_FEEDBACK_CATEGORIES = [
  "environment",
  "tooling",
  "instructions",
] as const;

export const harnessFeedbackCategorySchema = z.enum(
  HARNESS_FEEDBACK_CATEGORIES
);

export const TRIAGE_STAGES = ["verifier", "triage"] as const;

export const triageStageSchema = z.enum(TRIAGE_STAGES);

export type TriageStage = z.infer<typeof triageStageSchema>;

export const stageStatusSchema = z.enum([
  "pending",
  "running",
  "succeeded",
  "failed",
  "skipped",
]);

export const runStageSchema = z.object({
  error: z.string().optional(),
  finishedAt: z.number().optional(),
  startedAt: z.number().optional(),
  status: stageStatusSchema,
});

export const runStagesSchema = z.object({
  triage: runStageSchema,
  verifier: runStageSchema,
});

export type RunStages = z.infer<typeof runStagesSchema>;

const relatedItemSourceSchema = z.enum(["jira", "community", "other"]);

const legacyVerifierVerdictSchema = z.object({
  gate: z.enum(["passed", "failed"]),
  rationale: z.string(),
  relatedItems: z.array(
    z.object({
      confidence: z.enum(["high", "medium", "low"]),
      rationale: z.string(),
      relation: z.enum(["potential_duplicate", "related"]),
      snippet: z.string().optional(),
      source: relatedItemSourceSchema,
      title: z.string(),
      url: z.string(),
    })
  ),
  sources: z.array(z.object({ title: z.string(), url: z.string() })),
  summary: z.string(),
});

const gradedReferenceFields = {
  rationale: z.string(),
  snippet: z.string().optional(),
  title: z.string(),
  url: z.string(),
};

const duplicateReferenceFields = {
  ...gradedReferenceFields,
  relation: z.literal("potential_duplicate"),
  source: z.literal("jira"),
};

const gradedVerifierVerdictSchema = legacyVerifierVerdictSchema
  .omit({ relatedItems: true })
  .extend({
    relatedItems: z.array(
      z.union([
        z.object({ ...duplicateReferenceFields, grade: z.literal("A") }),
        z.object({
          ...duplicateReferenceFields,
          grade: z.literal("B"),
          missingEvidence: z.string(),
        }),
        z.object({
          ...duplicateReferenceFields,
          conflictingEvidence: z.string(),
          grade: z.literal("C"),
        }),
        z.object({
          ...gradedReferenceFields,
          grade: z.enum(["A", "B", "C"]),
          relation: z.literal("related"),
          source: relatedItemSourceSchema,
        }),
      ])
    ),
    rubricVersion: z.literal(1),
  });

export const verifierVerdictSchema = z.union([
  gradedVerifierVerdictSchema,
  legacyVerifierVerdictSchema,
]);

export type StoredVerifierVerdict = z.infer<typeof verifierVerdictSchema>;

export const ticketSnapshotSchema = z.object({
  affectedVersions: z.array(z.string()),
  comments: z.array(z.object({ author: z.string(), body: z.string() })),
  description: z.string(),
  summary: z.string(),
});

export type TicketSnapshot = z.infer<typeof ticketSnapshotSchema>;

export const runResultSchema = z.object({
  checks: z.array(
    z.object({
      apps: z.array(z.object({ id: z.string(), version: z.string() })),
      details: z.string(),
      dhis2Version: z.string(),
      verdict: checkVerdictSchema,
    })
  ),
  overallVerdict: overallVerdictSchema,
  summary: z.string(),
});

export type RunResult = z.infer<typeof runResultSchema>;

export const sharedInstanceSchema = z.object({
  expiresAt: z.number(),
  port: z.number(),
  sharedAt: z.number(),
  url: z.string(),
});

export type SharedInstance = z.infer<typeof sharedInstanceSchema>;

export const turnAttachmentSchema = z.object({
  fileName: z.string(),
  storageId: z.string(),
  uploadId: z.string().optional(),
});

export type TurnAttachment = z.infer<typeof turnAttachmentSchema>;
