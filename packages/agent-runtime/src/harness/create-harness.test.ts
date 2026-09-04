import assert from "node:assert/strict";
import test from "node:test";

import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

import {
  createExecutionHarnessAdapter,
  ExecutionHarnessConfigurationError,
  resolveExecutionHarnessConfig,
  toClaudeCodeHarnessSettings,
} from "../index.ts";

const environmentVariables = {
  model: "TEST_HARNESS_MODEL",
  reasoningEffort: "TEST_HARNESS_REASONING_EFFORT",
};

test("resolves provider configuration with caller-owned environment names", () => {
  const config = resolveExecutionHarnessConfig(
    "claude-code",
    {
      CLAUDE_CODE_OAUTH_TOKEN: "claude-test-token",
      TEST_HARNESS_MODEL: "claude-test-model",
      TEST_HARNESS_REASONING_EFFORT: "high",
    },
    { environmentVariables }
  );

  assert.deepEqual(config, {
    model: "claude-test-model",
    oauthToken: "claude-test-token",
    provider: "claude-code",
    reasoningEffort: "high",
  });
  assert.deepEqual(toClaudeCodeHarnessSettings(config), {
    auth: { anthropic: {} },
    model: "claude-test-model",
  });
});

test("adds only the skills supplied by the consuming agent", () => {
  const skill: HarnessAgentSkill = {
    content: "Use this only in the consumer.",
    description: "A consumer-owned skill.",
    name: "consumer-skill",
  };
  const adapter = createExecutionHarnessAdapter(
    {
      provider: "codex",
      reasoningEffort: "medium",
    },
    { additionalSkills: { codex: [skill] } }
  );

  assert.deepEqual(
    adapter.additionalSkills?.map((value) => value.name),
    ["consumer-skill"]
  );
});

test("rejects missing Claude credentials", () => {
  assert.throws(
    () =>
      resolveExecutionHarnessConfig(
        "claude-code",
        {},
        { environmentVariables }
      ),
    (error: unknown) =>
      error instanceof ExecutionHarnessConfigurationError &&
      /CLAUDE_CODE_OAUTH_TOKEN/.test(error.message)
  );
});
