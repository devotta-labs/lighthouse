import assert from "node:assert/strict";
import { test } from "node:test";

import { bridgeRequestSchema } from "../bridge-schema.ts";

test("validates each bridge operation's inputs without coercing missing values", () => {
  for (const invalid of [
    { operation: "unknown", sandboxName: "sandbox" },
    { operation: "upload", sandboxName: "sandbox", targetPath: "/file" },
    { command: 42, operation: "exec", sandboxName: "sandbox" },
    { harnessProvider: "other", operation: "start", sandboxName: "sandbox" },
    {
      harnessProvider: "codex",
      operation: "start",
      ports: ["8080"],
      sandboxName: "sandbox",
    },
    {
      env: { TOKEN: 42 },
      harnessProvider: "codex",
      operation: "start",
      sandboxName: "sandbox",
    },
  ]) {
    assert.equal(bridgeRequestSchema.safeParse(invalid).success, false);
  }

  assert.deepEqual(
    bridgeRequestSchema.parse({
      command: "pwd",
      operation: "exec",
      sandboxName: "sandbox",
    }),
    { command: "pwd", env: {}, operation: "exec", sandboxName: "sandbox" }
  );
});

test("preserves network policy rules and rejects ambiguous forwarding", () => {
  const payload = {
    networkPolicy: {
      allow: {
        "example.test": [
          {
            match: { method: ["POST"] },
            transform: [{ headers: { authorization: "placeholder" } }],
          },
        ],
      },
      subnets: { deny: ["10.0.0.0/8"] },
    },
    operation: "network-policy",
    sandboxName: "sandbox",
  };

  assert.deepEqual(bridgeRequestSchema.parse(payload), payload);
  assert.equal(
    bridgeRequestSchema.safeParse({
      ...payload,
      networkPolicy: {
        allow: {
          "example.test": [{ forwardURL: "https://proxy.test", transform: [] }],
        },
      },
    }).success,
    false
  );
});
