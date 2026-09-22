import assert from "node:assert/strict";
import test from "node:test";

import { workflowRunRecordSchema } from "../run-record.ts";

const result = {
  checks: [
    {
      apps: [],
      details: "The API returned E1007.",
      dhis2Version: "2.42",
      verdict: "reproduced" as const,
    },
  ],
  overallVerdict: "reproduced" as const,
  summary: "The issue reproduced on 2.42.",
};

test("validates and preserves a production-shaped run record", () => {
  const parsed = workflowRunRecordSchema.parse({
    artifacts: [
      {
        displayName: "Evidence",
        fileType: "application/json",
        id: "artifact-1",
      },
    ],
    jiraKey: "DHIS2-21870",
    result,
    runStatus: "succeeded",
    transcript: [{ parts: [], role: "assistant" }],
    workflowRunId: "workflow-1",
  });

  assert.equal(parsed.workflowRunId, "workflow-1");
  assert.equal(parsed.artifacts?.[0]?.id, "artifact-1");
});

test("accepts a failed run without result, artifacts, or transcript", () => {
  const parsed = workflowRunRecordSchema.parse({
    jiraKey: "DHIS2-21870",
    result: null,
    runStatus: "failed",
  });

  assert.equal(parsed.result, null);
});

test("preserves legacy comparison data for replay compatibility", () => {
  const comparison = {
    hardChecks: 1,
    hardMismatches: 0,
    rows: ["overall: expected reproduced, got reproduced ✓"],
  };

  const parsed = workflowRunRecordSchema.parse({
    comparison,
    jiraKey: "DHIS2-21870",
    result,
    runStatus: "succeeded",
  });

  assert.deepEqual(parsed.comparison, comparison);
});

test("normalizes the historical blocked verdict for replay compatibility", () => {
  const parsed = workflowRunRecordSchema.parse({
    jiraKey: "DHIS2-21870",
    result: {
      ...result,
      checks: [{ ...result.checks[0], verdict: "blocked" }],
    },
    runStatus: "succeeded",
  });

  assert.equal(parsed.result?.checks[0]?.verdict, "skipped");
});

test("rejects malformed Jira keys, results, and artifacts", () => {
  assert.throws(() =>
    workflowRunRecordSchema.parse({
      jiraKey: "21870",
      result,
      runStatus: "succeeded",
    })
  );
  assert.throws(() =>
    workflowRunRecordSchema.parse({
      jiraKey: "DHIS2-21870",
      result: { ...result, overallVerdict: "maybe" },
      runStatus: "succeeded",
    })
  );
  assert.throws(() =>
    workflowRunRecordSchema.parse({
      artifacts: [{ displayName: "Missing file type" }],
      jiraKey: "DHIS2-21870",
    })
  );
});
