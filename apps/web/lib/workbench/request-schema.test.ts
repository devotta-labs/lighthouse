import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { WORKBENCH_LIMITS } from "@workspace/backend/workbench";

import { readJsonRequest, workbenchTurnLaunchSchema } from "./request-schema";

const TURN_ID = "4f2c1b7e-8a3d-4e6f-9b1a-2c3d4e5f6a70";

describe("Workbench request validation", () => {
  it("accepts a bounded launch request", () => {
    const result = workbenchTurnLaunchSchema.safeParse({
      turnId: TURN_ID,
      workflowToken: "workflow-secret",
    });

    assert.equal(result.success, true);
  });

  it("rejects malformed, unknown, and unsupported fields", () => {
    assert.equal(
      workbenchTurnLaunchSchema.safeParse({
        turnId: TURN_ID,
        version: "2.42",
        workflowToken: "workflow-secret",
      }).success,
      false
    );
    assert.equal(
      workbenchTurnLaunchSchema.safeParse({
        turnId: TURN_ID,
        workflowToken: "",
      }).success,
      false
    );
  });

  it("bounds JSON request bodies before parsing", async () => {
    const oversized = new Request("https://example.test/workbench", {
      body: JSON.stringify({
        prompt: "x".repeat(WORKBENCH_LIMITS.requestBytes),
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });

    const malformed = new Request("https://example.test/workbench", {
      body: "{",
      method: "POST",
    });

    assert.equal(await readJsonRequest(oversized), null);
    assert.equal(await readJsonRequest(malformed), null);
  });
});
