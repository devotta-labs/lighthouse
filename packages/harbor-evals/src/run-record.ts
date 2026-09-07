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

export const workflowRunRecordSchema = z
  .object({
    artifacts: z
      .array(
        z
          .object({
            fileType: z.string(),
          })
          .passthrough()
      )
      .optional(),
    jiraKey: z.string().regex(/^DHIS2-\d+$/),
    result: compatibleTriageResultSchema.nullish(),
    runStatus: z.string().nullish(),
    transcript: z.array(z.unknown()).optional(),
  })
  .passthrough();

export type WorkflowRunRecord = z.infer<typeof workflowRunRecordSchema>;
