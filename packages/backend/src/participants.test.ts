import assert from "node:assert/strict";
import test from "node:test";

import {
  type AttributableRun,
  participantUserIdsFromRuns,
  toParticipants,
} from "./participants";

const run = (
  status: AttributableRun["status"],
  startedByUserId?: string
): AttributableRun => ({ startedByUserId, status });

test("counts only retained runs", () => {
  assert.deepEqual(
    participantUserIdsFromRuns([
      run("queued", "queued-user"),
      run("running", "running-user"),
      run("cancelling", "cancelling-user"),
      run("succeeded", "succeeded-user"),
      run("failed", "failed-user"),
    ]),
    ["succeeded-user", "failed-user"]
  );
});

test("deduplicates a user with several runs, keeping newest activity first", () => {
  assert.deepEqual(
    participantUserIdsFromRuns([
      run("succeeded", "ada"),
      run("failed", "grace"),
      run("succeeded", "ada"),
    ]),
    ["ada", "grace"]
  );
});

test("ignores runs without attribution", () => {
  assert.deepEqual(
    participantUserIdsFromRuns([run("succeeded"), run("failed", "ada")]),
    ["ada"]
  );
});

test("resolves current names and leaves unknown users unresolved", () => {
  assert.deepEqual(
    toParticipants(["ada", "ghost"], new Map([["ada", "Ada Lovelace"]])),
    [
      { name: "Ada Lovelace", userId: "ada" },
      { name: null, userId: "ghost" },
    ]
  );
});
