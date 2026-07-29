import { z } from "zod"

import { triageResultSchema } from "@workspace/triage-agent/result-schema"

function normalizeLegacyResult(value: unknown): unknown {
  if (typeof value !== "object" || value === null) return value
  const result = value as Record<string, unknown>
  if (!Array.isArray(result.checks)) return value

  return {
    ...result,
    checks: result.checks.map((value) => {
      if (typeof value !== "object" || value === null) return value
      const check = value as Record<string, unknown>
      return check.verdict === "blocked"
        ? { ...check, verdict: "skipped" }
        : value
    }),
  }
}

const compatibleTriageResultSchema = z.preprocess(
  normalizeLegacyResult,
  triageResultSchema
)

export const workflowRunRecordSchema = z
  .object({
    jiraKey: z.string().regex(/^DHIS2-\d+$/),
    runStatus: z.string().nullish(),
    result: compatibleTriageResultSchema.nullish(),
    artifacts: z
      .array(
        z
          .object({
            fileType: z.string(),
          })
          .passthrough()
      )
      .optional(),
    transcript: z.array(z.unknown()).optional(),
  })
  .passthrough()

export type WorkflowRunRecord = z.infer<typeof workflowRunRecordSchema>
