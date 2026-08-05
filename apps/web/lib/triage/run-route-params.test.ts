import assert from "node:assert/strict";
import test from "node:test";

import { runRouteParamsSchema } from "./run-route-params";

const validParams = {
  jiraKey: "DHIS2-21936",
  runId: "jn74e8ct1se6y8wa6anmfyhzbh8bwcnd",
};

test("accepts a valid triage run route", () => {
  assert.deepEqual(runRouteParamsSchema.parse(validParams), validParams);
});

test("rejects empty or non-string run IDs", () => {
  for (const runId of ["", " ", null, 42]) {
    assert.equal(
      runRouteParamsSchema.safeParse({ ...validParams, runId }).success,
      false
    );
  }
});

test("rejects an empty Jira key", () => {
  assert.equal(
    runRouteParamsSchema.safeParse({ ...validParams, jiraKey: " " }).success,
    false
  );
});
