import { triageResultSchema } from "@workspace/triage-agent/result-schema";
import { z } from "zod";

function normalizeLegacyResult(value: unknown): unknown {
  if (typeof value !== "object" || value === null) {
    return value;
  }
  const result = value as Record<string, unknown>;
  if (!Array.isArray(result.checks)) {
    return value;
  }

  return {
    ...result,
    checks: result.checks.map((checkValue) => {
      if (typeof checkValue !== "object" || checkValue === null) {
        return checkValue;
      }
      const check = checkValue as Record<string, unknown>;
      return check.verdict === "blocked"
        ? { ...check, verdict: "skipped" }
        : checkValue;
    }),
  };
}

const compatibleTriageResultSchema = z.preprocess(
  normalizeLegacyResult,
  triageResultSchema
);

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
