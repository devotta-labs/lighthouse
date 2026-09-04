import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { WORKBENCH_LIMITS } from "@workspace/backend/workbench";

import {
  readJsonRequest,
  workbenchRunRequestSchema,
  workbenchTurnRequestSchema,
} from "./request-schema";

describe("Workbench request validation", () => {
  it("accepts a bounded run request", () => {
    const result = workbenchRunRequestSchema.safeParse({
      attachments: [{ uploadId: "upload-1" }],
      harness: "codex",
      prompt: "Inspect the instance",
    });

    assert.equal(result.success, true);
  });

  it("accepts an optional database", () => {
    const result = workbenchRunRequestSchema.safeParse({
      databaseId: "database-1",
      harness: "codex",
      prompt: "Inspect the instance",
    });

    assert.equal(result.success, true);
  });

  it("rejects oversized prompts and attachment lists", () => {
    assert.equal(
      workbenchTurnRequestSchema.safeParse({
        prompt: "x".repeat(WORKBENCH_LIMITS.promptCharacters + 1),
      }).success,
      false
    );
    assert.equal(
      workbenchTurnRequestSchema.safeParse({
        attachments: Array.from(
          { length: WORKBENCH_LIMITS.attachmentsPerTurn + 1 },
          (_, index) => ({ uploadId: `upload-${index}` })
        ),
        prompt: "Inspect",
      }).success,
      false
    );
  });

  it("rejects malformed, unknown, and unsupported fields", () => {
    assert.equal(
      workbenchRunRequestSchema.safeParse({
        databaseId: "database-1",
        harness: "codex",
        prompt: "Inspect",
        version: "2.42",
      }).success,
      false
    );
    assert.equal(
      workbenchTurnRequestSchema.safeParse({
        prompt: "Inspect",
        storageId: "unowned-storage-id",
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
