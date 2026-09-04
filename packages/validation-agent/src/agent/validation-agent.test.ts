import assert from "node:assert/strict";
import test from "node:test";

import type { HarnessAgentAdapter } from "@ai-sdk/harness/agent";
import type { Sandbox } from "@vercel/sandbox";
import type {
  ClaudeCodeHarness,
  ExecutionHarnessAdapter,
} from "@workspace/agent-runtime";

import {
  VALIDATION_AGENT_INSTRUCTIONS,
  VALIDATION_SMOKE_TEST_PROMPT,
} from "./prompt.ts";
import { createValidationAgent } from "./validation-agent.ts";

const executionHarness: ExecutionHarnessAdapter<ClaudeCodeHarness> = {
  harness: {
    builtinTools: {},
    async doStart() {
      throw new Error("The construction test does not start a session.");
    },
    harnessId: "claude-code",
    specificationVersion: "harness-v1",
  } as HarnessAgentAdapter as ClaudeCodeHarness,
  provider: "claude-code",
  sandboxEnvironment: {},
};

const attachedSandbox = {
  name: "validation-agent-test",
  routes: [],
} as unknown as Sandbox;

test("creates a Claude-only agent with no custom tools", () => {
  const agent = createValidationAgent({
    executionHarness,
    sandbox: attachedSandbox,
  });

  assert.equal(agent.harnessId, "claude-code");
  assert.equal(agent.id, "validation-agent");
  assert.deepEqual(agent.tools, {});
});

test("keeps the validation instructions and smoke test narrow", () => {
  assert.match(VALIDATION_AGENT_INSTRUCTIONS, /no custom tools and no skills/i);
  assert.match(VALIDATION_AGENT_INSTRUCTIONS, /Do not access Jira/);
  assert.match(VALIDATION_AGENT_INSTRUCTIONS, /Do not access DHIS2/);
  assert.match(VALIDATION_SMOKE_TEST_PROMPT, /current working directory/);
  assert.match(VALIDATION_SMOKE_TEST_PROMPT, /Node\.js version/);
  assert.match(VALIDATION_SMOKE_TEST_PROMPT, /.validation-agent-marker/);
  assert.match(VALIDATION_SMOKE_TEST_PROMPT, /VALIDATION_AGENT_OK/);
});
