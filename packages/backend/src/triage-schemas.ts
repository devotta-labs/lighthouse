import { convexToZod, withSystemFields } from "convex-helpers/server/zod4";
import { z } from "zod";

import schema, {
  executionHarnessProvider,
  ticketSnapshot,
} from "../convex/schema";
import { idSchema } from "./validation";

export const executionHarnessProviderSchema = convexToZod(
  executionHarnessProvider
);

export const triageRunRequestSchema = z.object({
  jiraKey: z.string(),
  harness: executionHarnessProviderSchema,
  rerunNote: z
    .string()
    .refine((value) => value.trim().length > 0)
    .optional(),
  sandboxName: z
    .string()
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/)
    .optional(),
  skipVerifier: z.boolean().optional(),
});

export const harborAuthorizationSchema = z
  .object({
    permission: z.enum(["start", "read"]),
    workflowRunId: z.string().optional(),
  })
  .refine(
    (body) => body.workflowRunId === undefined || body.permission === "read",
    { message: "Invalid workflow access request.", path: ["workflowRunId"] }
  );

export const harborStartRunSchema = z.object({
  harness: executionHarnessProviderSchema,
  ticket: z.object({
    jiraKey: z.string(),
    summary: z.string(),
    jiraUrl: z.string(),
    issueType: z.string().optional(),
  }),
  ticketSnapshot: convexToZod(ticketSnapshot),
  workflowCapabilityHash: z.string().regex(/^[0-9a-f]{64}$/),
});

export const harborStartRunResponseSchema = z.object({
  ticketId: idSchema("tickets"),
  runId: idSchema("triageRuns"),
});

export const startedWorkflowRunSchema = z.object({
  convexRunId: idSchema("triageRuns"),
  workflowRunId: z.string().min(1),
});

export const workflowRunResultSchema = z.object({
  completedAt: z.string().optional(),
  createdAt: z.string(),
  result: z.object({
    sessionId: z.string(),
    finishReason: z.string(),
    usage: z
      .object({
        inputTokens: z.number().optional(),
        outputTokens: z.number().optional(),
      })
      .optional(),
  }),
  startedAt: z.string().optional(),
});

export const triageRunRecordSchema = z.object({
  run: z.object(
    withSystemFields(
      "triageRuns",
      convexToZod(
        schema.tables.triageRuns.validator.omit("workflowCapabilityHash")
      ).shape
    )
  ),
  artifacts: z.array(
    z.object({
      ...withSystemFields(
        "artifacts",
        convexToZod(schema.tables.artifacts.validator).shape
      ),
      url: z.string().nullable(),
    })
  ),
});
