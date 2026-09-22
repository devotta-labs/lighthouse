import { triageResultSchema } from "@workspace/triage-agent/result-schema";
import { z } from "zod";

const checkSchema = triageResultSchema.shape.checks.element;

const compatibleTriageResultSchema = triageResultSchema.extend({
  checks: z.array(
    checkSchema.extend({
      verdict: z
        .union([checkSchema.shape.verdict, z.literal("blocked")])
        .transform((verdict) => (verdict === "blocked" ? "skipped" : verdict)),
    })
  ),
});

export const workflowRunRecordSchema = z.looseObject({
  artifacts: z
    .array(
      z.looseObject({
        fileType: z.string(),
      })
    )
    .optional(),
  jiraKey: z.string().regex(/^DHIS2-\d+$/u),
  result: compatibleTriageResultSchema.nullish(),
  runStatus: z.string().nullish(),
  transcript: z.array(z.unknown()).optional(),
});

export type WorkflowRunRecord = z.infer<typeof workflowRunRecordSchema>;
