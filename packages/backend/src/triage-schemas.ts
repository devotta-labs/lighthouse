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
  harness: executionHarnessProviderSchema,
  jiraKey: z.string(),
  rerunNote: z
    .string()
    .refine((value) => value.trim().length > 0)
    .optional(),
  sandboxName: z
    .string()
    .regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u)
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
    issueType: z.string().optional(),
    jiraKey: z.string(),
    jiraUrl: z.string(),
    summary: z.string(),
  }),
  ticketSnapshot: convexToZod(ticketSnapshot),
  workflowCapabilityHash: z.string().regex(/^[0-9a-f]{64}$/u),
});

export const harborStartRunResponseSchema = z.object({
  runId: idSchema("triageRuns"),
  ticketId: idSchema("tickets"),
});

export const startedWorkflowRunSchema = z.object({
  convexRunId: idSchema("triageRuns"),
  workflowRunId: z.string().min(1),
});

export const workflowRunResultSchema = z.object({
  completedAt: z.string().optional(),
  createdAt: z.string(),
  result: z.object({
    finishReason: z.string(),
    sessionId: z.string(),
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
  artifacts: z.array(
    z.object({
      ...withSystemFields(
        "artifacts",
        convexToZod(schema.tables.artifacts.validator).shape
      ),
      url: z.string().nullable(),
    })
  ),
  run: z.object(
    withSystemFields(
      "triageRuns",
      convexToZod(
        schema.tables.triageRuns.validator.omit("workflowCapabilityHash")
      ).shape
    )
  ),
});
