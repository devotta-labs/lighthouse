import assert from "node:assert/strict";
import { test } from "node:test";
import { bridgeRequestSchema } from "../bridge-schema.ts";

test("validates each bridge operation's inputs without coercing missing values", () => {
  for (const invalid of [
    { operation: "unknown", sandboxName: "sandbox" },
    { operation: "upload", sandboxName: "sandbox", targetPath: "/file" },
    { operation: "exec", sandboxName: "sandbox", command: 42 },
    { operation: "start", sandboxName: "sandbox", harnessProvider: "other" },
    {
      operation: "start",
      sandboxName: "sandbox",
      harnessProvider: "codex",
      ports: ["8080"],
    },
    {
      operation: "start",
      sandboxName: "sandbox",
      harnessProvider: "codex",
      env: { TOKEN: 42 },
    },
  ]) {
    assert.equal(bridgeRequestSchema.safeParse(invalid).success, false);
  }
  assert.deepEqual(
    bridgeRequestSchema.parse({
      operation: "exec",
      sandboxName: "sandbox",
      command: "pwd",
    }),
    { operation: "exec", sandboxName: "sandbox", command: "pwd", env: {} }
  );
});

test("preserves network policy rules and rejects ambiguous forwarding", () => {
  const payload = {
    operation: "network-policy",
    sandboxName: "sandbox",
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
