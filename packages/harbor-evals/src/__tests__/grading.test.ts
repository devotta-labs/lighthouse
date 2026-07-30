import assert from "node:assert/strict"
import test from "node:test"

import {
  defineSuite,
  gradeSuite,
  overallVerdict,
  versionMatrix,
  workflowCompleted,
} from "../graders/index.ts"
import type { Grader } from "../graders/index.ts"
import { readExpectation } from "./fixtures.ts"

const suite = defineSuite([
  workflowCompleted(),
  overallVerdict(),
  versionMatrix(),
])

test("passes a completed run matching a strict dataset case", async () => {
  const grade = gradeSuite(
    {
      jiraKey: "DHIS2-21870",
      runStatus: "succeeded",
      result: {
        overallVerdict: "reproduced",
        summary: "The issue reproduced on 2.42 and 2.41.",
        checks: [
          {
            dhis2Version: "2.44 (dev)",
            apps: [],
            verdict: "notReproduced",
            details: "The import succeeded.",
          },
          {
            dhis2Version: "2.43",
            apps: [],
            verdict: "notReproduced",
            details: "The import succeeded.",
          },
          {
            dhis2Version: "2.42",
            apps: [],
            verdict: "reproduced",
            details: "The import returned E1007.",
          },
          {
            dhis2Version: "2.41",
            apps: [],
            verdict: "reproduced",
            details: "The import returned E1007.",
          },
        ],
      },
    },
    await readExpectation("DHIS2-21870"),
    suite
  )

  assert.equal(grade.passed, true)
  assert.equal(grade.hardScore, 100)
  assert.equal(grade.hardChecks, 5)
  assert.equal(grade.hardMismatches, 0)
})

test("returns partial percentage credit for hard-check mismatches", async () => {
  const grade = gradeSuite(
    {
      jiraKey: "DHIS2-21870",
      runStatus: "succeeded",
      result: {
        overallVerdict: "reproduced",
        summary: "One version verdict was incorrect.",
        checks: [
          {
            dhis2Version: "2.44 (dev)",
            apps: [],
            verdict: "reproduced",
            details: "Incorrect result.",
          },
          {
            dhis2Version: "2.43",
            apps: [],
            verdict: "notReproduced",
            details: "The import succeeded.",
          },
          {
            dhis2Version: "2.42",
            apps: [],
            verdict: "reproduced",
            details: "The import returned E1007.",
          },
          {
            dhis2Version: "2.41",
            apps: [],
            verdict: "reproduced",
            details: "The import returned E1007.",
          },
        ],
      },
    },
    await readExpectation("DHIS2-21870"),
    suite
  )

  assert.equal(grade.passed, false)
  assert.equal(grade.workflowCompleted, true)
  assert.equal(grade.hardScore, 80)
  assert.equal(grade.hardChecks, 5)
  assert.equal(grade.hardMismatches, 1)
})

test("fails a run that never reported a result", async () => {
  const grade = gradeSuite(
    {
      jiraKey: "DHIS2-21870",
      runStatus: "failed",
      result: null,
    },
    await readExpectation("DHIS2-21870"),
    suite
  )

  assert.equal(grade.passed, false)
  assert.equal(grade.workflowCompleted, false)
  assert.equal(grade.hardScore, 0)
  assert.equal(grade.hardChecks, 1)
  assert.equal(grade.hardMismatches, 1)
})

test("rejects a run record for another task", async () => {
  const expected = await readExpectation("DHIS2-21870")
  assert.throws(
    () =>
      gradeSuite(
        {
          jiraKey: "DHIS2-21884",
          runStatus: "succeeded",
          result: null,
        },
        expected,
        suite
      ),
    /does not match/
  )
})

test("combines component percentages using explicit weights", async () => {
  const perfect: Grader = () => ({
    id: "perfect_boolean",
    score: 100,
    weight: 1,
    requiredForPass: true,
    gate: false,
    rows: [],
  })
  const partial: Grader = () => ({
    id: "partial_matrix",
    score: 75,
    weight: 4,
    requiredForPass: true,
    gate: false,
    rows: [],
  })
  const grade = gradeSuite(
    {
      jiraKey: "DHIS2-21870",
      runStatus: "succeeded",
      result: {
        overallVerdict: "reproduced",
        summary: "Completed.",
        checks: [],
      },
    },
    await readExpectation("DHIS2-21870"),
    defineSuite([workflowCompleted(), perfect, partial])
  )

  assert.equal(grade.hardScore, 80)
  assert.equal(grade.hardChecks, 5)
  assert.equal(grade.hardMismatches, 1)
  assert.equal(grade.passed, false)
})
