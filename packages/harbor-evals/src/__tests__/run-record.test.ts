import assert from "node:assert/strict"
import test from "node:test"

import { workflowRunRecordSchema } from "../run-record.ts"

const result = {
  overallVerdict: "reproduced" as const,
  summary: "The issue reproduced on 2.42.",
  checks: [
    {
      dhis2Version: "2.42",
      apps: [],
      verdict: "reproduced" as const,
      details: "The API returned E1007.",
    },
  ],
}

test("validates and preserves a production-shaped run record", () => {
  const parsed = workflowRunRecordSchema.parse({
    jiraKey: "DHIS2-21870",
    runStatus: "succeeded",
    result,
    artifacts: [
      {
        id: "artifact-1",
        displayName: "Evidence",
        fileType: "application/json",
      },
    ],
    transcript: [{ role: "assistant", parts: [] }],
    workflowRunId: "workflow-1",
  })

  assert.equal(parsed.workflowRunId, "workflow-1")
  assert.equal(parsed.artifacts?.[0]?.id, "artifact-1")
})

test("accepts a failed run without result, artifacts, or transcript", () => {
  const parsed = workflowRunRecordSchema.parse({
    jiraKey: "DHIS2-21870",
    runStatus: "failed",
    result: null,
  })

  assert.equal(parsed.result, null)
})

test("preserves legacy comparison data for replay compatibility", () => {
  const comparison = {
    rows: ["overall: expected reproduced, got reproduced ✓"],
    hardChecks: 1,
    hardMismatches: 0,
  }
  const parsed = workflowRunRecordSchema.parse({
    jiraKey: "DHIS2-21870",
    runStatus: "succeeded",
    result,
    comparison,
  })

  assert.deepEqual(parsed.comparison, comparison)
})

test("normalizes the historical blocked verdict for replay compatibility", () => {
  const parsed = workflowRunRecordSchema.parse({
    jiraKey: "DHIS2-21870",
    runStatus: "succeeded",
    result: {
      ...result,
      checks: [{ ...result.checks[0], verdict: "blocked" }],
    },
  })

  assert.equal(parsed.result?.checks[0]?.verdict, "skipped")
})

test("rejects malformed Jira keys, results, and artifacts", () => {
  assert.throws(() =>
    workflowRunRecordSchema.parse({
      jiraKey: "21870",
      runStatus: "succeeded",
      result,
    })
  )
  assert.throws(() =>
    workflowRunRecordSchema.parse({
      jiraKey: "DHIS2-21870",
      runStatus: "succeeded",
      result: { ...result, overallVerdict: "maybe" },
    })
  )
  assert.throws(() =>
    workflowRunRecordSchema.parse({
      jiraKey: "DHIS2-21870",
      artifacts: [{ displayName: "Missing file type" }],
    })
  )
})
