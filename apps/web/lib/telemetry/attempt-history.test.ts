import assert from "node:assert/strict";
import { test } from "node:test";
import { terminalAttemptHistory } from "./attempt-history.ts";

test("terminal diagnosis excludes recovered steps and earlier stages", () => {
  const attempts = [
    {
      stepId: "verifier",
      stage: "verifier",
      attempt: 1,
      startedAt: 1,
      status: "failed",
      error: "old failure",
    },
    {
      stepId: "verifier",
      stage: "verifier",
      attempt: 2,
      startedAt: 2,
      status: "finished",
    },
    {
      stepId: "slice-one",
      stage: "triage",
      attempt: 1,
      startedAt: 3,
      status: "failed",
      error: "recovered failure",
    },
    {
      stepId: "slice-one",
      stage: "triage",
      attempt: 2,
      startedAt: 4,
      status: "finished",
    },
    {
      stepId: "slice-two",
      stage: "triage",
      attempt: 1,
      startedAt: 5,
      status: "failed",
      error: "PUT timed out",
    },
    {
      stepId: "slice-two",
      stage: "triage",
      attempt: 2,
      startedAt: 6,
      status: "failed",
      error: "Sandbox 400",
    },
  ];
  assert.equal(
    terminalAttemptHistory(attempts, "triage").firstFailure?.error,
    "PUT timed out"
  );
  assert.equal(
    terminalAttemptHistory(attempts.slice(0, 4), "triage").firstFailure,
    undefined
  );
  assert.equal(
    terminalAttemptHistory(attempts, "verifier").firstFailure,
    undefined
  );
});

test("an interrupted first attempt remains distinct from its later retry error", () => {
  const attempts = [
    {
      stepId: "slice",
      stage: "workbench",
      attempt: 1,
      startedAt: 1,
      status: "started",
    },
    {
      stepId: "slice",
      stage: "workbench",
      attempt: 2,
      startedAt: 2,
      status: "failed",
      error: "Sandbox 400",
    },
  ];
  assert.equal(
    terminalAttemptHistory(attempts, "workbench").firstFailure?.status,
    "started"
  );
  assert.equal(terminalAttemptHistory([], "workbench").firstFailure, undefined);
});
