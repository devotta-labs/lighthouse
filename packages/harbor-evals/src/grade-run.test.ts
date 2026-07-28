import assert from "node:assert/strict"
import test from "node:test"

import { gradeRunRecord } from "./grade-run.ts"

test("passes a completed run matching a strict dataset case", async () => {
  const grade = await gradeRunRecord({
    jiraKey: "DHIS2-21870",
    runStatus: "succeeded",
    result: {
      overallVerdict: "reproduced",
      checks: [
        { dhis2Version: "2.44 (dev)", verdict: "notReproduced" },
        { dhis2Version: "2.43", verdict: "notReproduced" },
        { dhis2Version: "2.42", verdict: "reproduced" },
        { dhis2Version: "2.41", verdict: "reproduced" },
      ],
    },
  })

  assert.equal(grade.passed, true)
  assert.equal(grade.hardMismatches, 0)
})

test("fails a run that never reported a result", async () => {
  const grade = await gradeRunRecord({
    jiraKey: "DHIS2-21870",
    runStatus: "failed",
    result: null,
  })

  assert.equal(grade.passed, false)
  assert.equal(grade.workflowCompleted, false)
  assert.equal(grade.hardMismatches, 1)
})

test("detects divergence from the legacy grader output", async () => {
  const grade = await gradeRunRecord({
    jiraKey: "DHIS2-21870",
    runStatus: "succeeded",
    result: {
      overallVerdict: "reproduced",
      checks: [
        { dhis2Version: "2.44", verdict: "notReproduced" },
        { dhis2Version: "2.43", verdict: "notReproduced" },
        { dhis2Version: "2.42", verdict: "reproduced" },
        { dhis2Version: "2.41", verdict: "reproduced" },
      ],
    },
    comparison: { hardMismatches: 0, rows: ["different"] },
  })

  assert.equal(grade.passed, false)
  assert.equal(grade.legacyComparisonParity, false)
})
