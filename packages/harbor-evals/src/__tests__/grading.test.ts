import assert from "node:assert/strict";
import test from "node:test";
import type { Grader } from "../graders/index.ts";
import {
  defineSuite,
  gradeSuite,
  overallVerdict,
  versionMatrix,
  workflowCompleted,
} from "../graders/index.ts";
import { readExpectation } from "./fixtures.ts";

const suite = defineSuite([
  workflowCompleted(),
  overallVerdict(),
  versionMatrix(),
]);

test("passes a completed run matching a strict dataset case", async () => {
  const grade = gradeSuite(
    {
      jiraKey: "DHIS2-21870",
      result: {
        checks: [
          {
            apps: [],
            details: "The import succeeded.",
            dhis2Version: "2.44 (dev)",
            verdict: "notReproduced",
          },
          {
            apps: [],
            details: "The import succeeded.",
            dhis2Version: "2.43",
            verdict: "notReproduced",
          },
          {
            apps: [],
            details: "The import returned E1007.",
            dhis2Version: "2.42",
            verdict: "reproduced",
          },
          {
            apps: [],
            details: "The import returned E1007.",
            dhis2Version: "2.41",
            verdict: "reproduced",
          },
        ],
        overallVerdict: "reproduced",
        summary: "The issue reproduced on 2.42 and 2.41.",
      },
      runStatus: "succeeded",
    },
    await readExpectation("DHIS2-21870"),
    suite
  );

  assert.equal(grade.passed, true);
  assert.equal(grade.hardScore, 100);
  assert.equal(grade.hardChecks, 5);
  assert.equal(grade.hardMismatches, 0);
});

test("returns partial percentage credit for hard-check mismatches", async () => {
  const grade = gradeSuite(
    {
      jiraKey: "DHIS2-21870",
      result: {
        checks: [
          {
            apps: [],
            details: "Incorrect result.",
            dhis2Version: "2.44 (dev)",
            verdict: "reproduced",
          },
          {
            apps: [],
            details: "The import succeeded.",
            dhis2Version: "2.43",
            verdict: "notReproduced",
          },
          {
            apps: [],
            details: "The import returned E1007.",
            dhis2Version: "2.42",
            verdict: "reproduced",
          },
          {
            apps: [],
            details: "The import returned E1007.",
            dhis2Version: "2.41",
            verdict: "reproduced",
          },
        ],
        overallVerdict: "reproduced",
        summary: "One version verdict was incorrect.",
      },
      runStatus: "succeeded",
    },
    await readExpectation("DHIS2-21870"),
    suite
  );

  assert.equal(grade.passed, false);
  assert.equal(grade.workflowCompleted, true);
  assert.equal(grade.hardScore, 80);
  assert.equal(grade.hardChecks, 5);
  assert.equal(grade.hardMismatches, 1);
});

test("fails a run that never reported a result", async () => {
  const grade = gradeSuite(
    {
      jiraKey: "DHIS2-21870",
      result: null,
      runStatus: "failed",
    },
    await readExpectation("DHIS2-21870"),
    suite
  );

  assert.equal(grade.passed, false);
  assert.equal(grade.workflowCompleted, false);
  assert.equal(grade.hardScore, 0);
  assert.equal(grade.hardChecks, 1);
  assert.equal(grade.hardMismatches, 1);
});

test("rejects a run record for another task", async () => {
  const expected = await readExpectation("DHIS2-21870");
  assert.throws(
    () =>
      gradeSuite(
        {
          jiraKey: "DHIS2-21884",
          result: null,
          runStatus: "succeeded",
        },
        expected,
        suite
      ),
    /does not match/
  );
});

test("combines component percentages using explicit weights", async () => {
  const perfect: Grader = () => ({
    gate: false,
    id: "perfect_boolean",
    requiredForPass: true,
    rows: [],
    score: 100,
    weight: 1,
  });
  const partial: Grader = () => ({
    gate: false,
    id: "partial_matrix",
    requiredForPass: true,
    rows: [],
    score: 75,
    weight: 4,
  });
  const grade = gradeSuite(
    {
      jiraKey: "DHIS2-21870",
      result: {
        checks: [],
        overallVerdict: "reproduced",
        summary: "Completed.",
      },
      runStatus: "succeeded",
    },
    await readExpectation("DHIS2-21870"),
    defineSuite([workflowCompleted(), perfect, partial])
  );

  assert.equal(grade.hardScore, 80);
  assert.equal(grade.hardChecks, 5);
  assert.equal(grade.hardMismatches, 1);
  assert.equal(grade.passed, false);
});
