import assert from "node:assert/strict";
import { test } from "node:test";
import type { CodexCredentialLease } from "@workspace/backend/client";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { FatalError } from "workflow";

import { reserveExecution } from "./reserve-execution";

type Reservation = Parameters<typeof reserveExecution>[0];
const runId = "run-1" as Id<"triageRuns">;
const lease: CodexCredentialLease = {
  authJson: "{}",
  credentialId: "credential-1" as Id<"codexCredentials">,
};

function setup(overrides: Partial<Reservation> = {}) {
  const events: string[] = [];
  const options: Reservation = {
    runId,
    needsCredential: true,
    inactiveMessage: "Run is no longer queued",
    claim: async () => {
      events.push("claim");
      return "claimed";
    },
    isActive: async () => true,
    createPool: () => ({
      acquire: async (id) => {
        assert.equal(id, runId);
        events.push("acquire");
        return lease;
      },
      release: async (id, credential) => {
        assert.equal(id, runId);
        assert.equal(credential, lease);
        events.push("release");
      },
    }),
    ...overrides,
  };
  return { events, options };
}

test("keeps the credential only after a successful claim", async () => {
  const { options, events } = setup();
  assert.equal(await reserveExecution(options), true);
  assert.deepEqual(events, ["acquire", "claim"]);
  for (const result of ["at_capacity", "not_queued"] as const) {
    events.length = 0;
    options.claim = async () => result;
    if (result === "not_queued") {
      await assert.rejects(reserveExecution(options), FatalError);
    } else {
      assert.equal(await reserveExecution(options), false);
    }
    assert.deepEqual(events, ["acquire", "release"]);
  }
});

test("releases a credential on a failed claim without masking the original error", async () => {
  const failure = new Error("Claim failed");
  const { options, events } = setup({
    claim: async () => {
      throw failure;
    },
  });
  await assert.rejects(reserveExecution(options), (error) => error === failure);
  assert.deepEqual(events, ["acquire", "release"]);
  options.createPool = () => ({
    acquire: async () => lease,
    release: async () => {
      throw new Error("Cleanup failed");
    },
  });
  await assert.rejects(reserveExecution(options), (error) => error === failure);
});

test("waits for exhausted credentials only while the run is active", async () => {
  const { options } = setup({
    createPool: () => ({
      acquire: async () => null,
      release: async () => assert.fail("No lease to release"),
    }),
    claim: async () => assert.fail("Cannot claim without a credential"),
  });
  assert.equal(await reserveExecution(options), false);
  options.isActive = async () => false;
  await assert.rejects(reserveExecution(options), {
    name: "FatalError",
    message: "Run is no longer queued",
  });
});

test("does not touch credentials for a harness that does not need them", async () => {
  const { options, events } = setup({
    needsCredential: false,
    createPool: () => assert.fail("This harness has no credential pool"),
    isActive: async () => assert.fail("The claim determines the state"),
  });
  assert.equal(await reserveExecution(options), true);
  assert.deepEqual(events, ["claim"]);
  options.claim = async () => "at_capacity";
  assert.equal(await reserveExecution(options), false);
  options.claim = async () => "not_queued";
  await assert.rejects(reserveExecution(options), FatalError);
});

test("treats missing configuration as fatal and preserves its cause", async () => {
  const failure = new Error("Missing pool secret");
  const { options } = setup({
    createPool: () => {
      throw failure;
    },
  });
  await assert.rejects(
    reserveExecution(options),
    (error) =>
      error instanceof FatalError &&
      error.cause === failure &&
      error.message === failure.message
  );
});
