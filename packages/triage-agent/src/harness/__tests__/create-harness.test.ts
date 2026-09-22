import assert from "node:assert/strict";
import test from "node:test";

import type {
  HarnessAgentAdapter,
  HarnessAgentAdapterSession,
  HarnessAgentStreamPart,
} from "@ai-sdk/harness/agent";

import type {
  ExecutionHarnessAdapter,
  ExecutionHarnessProvider,
} from "../index.ts";
import {
  createExecutionHarnessAdapter,
  ExecutionHarnessConfigurationError,
  resolveExecutionHarnessConfig,
  toClaudeCodeHarnessSettings,
  toCodexHarnessSettings,
} from "../index.ts";

test("resolves the Claude Code configuration", () => {
  const config = resolveExecutionHarnessConfig("claude-code", {
    CLAUDE_CODE_OAUTH_TOKEN: "claude-test-token",
  });

  assert.deepEqual(config, {
    oauthToken: "claude-test-token",
    provider: "claude-code",
    reasoningEffort: "medium",
  });
  assert.deepEqual(
    config.provider === "claude-code"
      ? toClaudeCodeHarnessSettings()
      : undefined,
    { auth: "direct" }
  );
});

test("selects Codex and translates model, effort, auth, and skills", () => {
  const config = resolveExecutionHarnessConfig("codex", {
    TRIAGE_HARNESS_MODEL: "codex-test-model",
    TRIAGE_HARNESS_REASONING_EFFORT: "high",
  });

  assert.deepEqual(config, {
    model: "codex-test-model",
    provider: "codex",
    reasoningEffort: "high",
  });
  assert.deepEqual(
    config.provider === "codex" ? toCodexHarnessSettings(config) : undefined,
    {
      auth: {},
      reasoningEffort: "high",
    }
  );

  const adapter = createExecutionHarnessAdapter(config);
  assert.equal(adapter.provider, "codex");
  assert.equal(adapter.harness.harnessId, "codex");
  assert.deepEqual(adapter.sandboxEnvironment, {});
  assert.deepEqual(
    adapter.additionalSkills?.map((skill) => skill.name),
    ["agent-browser"]
  );
});

test("the pinned Codex resolver cannot forward host API or Gateway auth", async () => {
  const environmentNames = [
    "OPENAI_API_KEY",
    "CODEX_API_KEY",
    "OPENAI_BASE_URL",
    "OPENAI_ORGANIZATION",
    "OPENAI_PROJECT",
    "AI_GATEWAY_API_KEY",
    "CODEX_ACCESS_TOKEN",
  ] as const;

  const previousEnvironment = Object.fromEntries(
    environmentNames.map((name) => [name, process.env[name]])
  );

  for (const name of environmentNames) {
    process.env[name] = `must-not-reach-codex-${name}`;
  }

  let bridgeEnvironment: Record<string, string> | undefined;
  const stopBeforeBridgeStart = new Error("captured bridge environment");

  const fakeSandbox = {
    defaultWorkingDirectory: "/tmp/codex-auth-resolver-test",
    async getPortEndpoint() {
      return { url: "ws://example.test" };
    },
    id: "codex-auth-resolver-test",
    ports: [4000],
    restricted() {
      return this;
    },
    async run({ command }: { command: string }) {
      if (command === 'printf "%s" "$HOME"') {
        return { exitCode: 0, stderr: "", stdout: "/home/test" };
      }

      return { exitCode: 0, stderr: "", stdout: "" };
    },
    async spawn({ env }: { env?: Record<string, string> }) {
      bridgeEnvironment = env;
      throw stopBeforeBridgeStart;
    },
    async writeTextFile() {},
  };

  try {
    const adapter = createExecutionHarnessAdapter({
      provider: "codex",
      reasoningEffort: "medium",
    });

    await assert.rejects(
      Promise.resolve(
        // SAFETY: This isolated SDK fixture is used only through the methods supplied below; no real session is created.
        adapter.harness.doStart({
          sandboxSession: fakeSandbox,
          sessionId: "codex-auth-resolver-test",
          sessionWorkDir: "/tmp/codex-auth-resolver-test/work",
        } as never)
      ),
      (cause: unknown) => cause === stopBeforeBridgeStart
    );

    assert.ok(bridgeEnvironment);

    for (const name of environmentNames) {
      assert.equal(
        bridgeEnvironment[name],
        undefined,
        `${name} reached the Codex bridge`
      );
    }
  } finally {
    for (const name of environmentNames) {
      const previous = previousEnvironment[name];

      if (previous === null || previous === undefined) {
        // eslint-disable-next-line typescript/no-dynamic-delete -- Unset env variables must be deleted; assigning undefined writes the string "undefined".
        delete process.env[name];
      } else {
        process.env[name] = previous;
      }
    }
  }
});

test("rejects unknown providers", () => {
  assert.throws(
    () =>
      // SAFETY: Deliberately invalid input exercises the runtime rejection of an unsupported provider.
      resolveExecutionHarnessConfig("unknown" as ExecutionHarnessProvider, {}),
    (cause: unknown) =>
      cause instanceof ExecutionHarnessConfigurationError &&
      /Unsupported execution harness/u.test(cause.message)
  );
});

for (const apiKeyName of [
  "OPENAI_API_KEY",
  "CODEX_API_KEY",
  "AI_GATEWAY_API_KEY",
] as const) {
  test(`rejects ${apiKeyName} instead of falling back to API billing`, () => {
    assert.throws(
      () =>
        resolveExecutionHarnessConfig("codex", {
          [apiKeyName]: "must-not-be-used",
        }),
      (cause: unknown) =>
        cause instanceof ExecutionHarnessConfigurationError &&
        cause.message.includes(`refuses ${apiKeyName}`) &&
        !cause.message.includes("must-not-be-used")
    );
  });
}

test("the adapter contract preserves request, stream, and cancellation semantics", async () => {
  const streamed: HarnessAgentStreamPart[] = [];
  let receivedPrompt: unknown;
  let receivedStartSignal: AbortSignal | undefined;

  const session: HarnessAgentAdapterSession = {
    async doCompact() {},
    async doContinueTurn() {
      throw new Error("not used");
    },
    async doDestroy() {},
    async doDetach() {
      return {
        data: {},
        harnessId: "contract-test",
        specificationVersion: "harness-v1",
        type: "resume-session",
      };
    },
    async doPromptTurn({ prompt, emit, abortSignal }) {
      receivedPrompt = prompt;
      emit({ id: "answer", type: "text-start" });
      emit({ delta: "translated", id: "answer", type: "text-delta" });
      emit({ id: "answer", type: "text-end" });

      // eslint-disable-next-line promise/avoid-new -- The fixture models the SDK abort event as a completion promise.
      const done = new Promise<void>((resolve, reject) => {
        if (!abortSignal) {
          resolve();

          return;
        }

        const rejectAbort = () =>
          reject(abortSignal.reason ?? new Error("cancelled"));

        if (abortSignal.aborted) {
          rejectAbort();
        } else {
          abortSignal.addEventListener("abort", rejectAbort, { once: true });
        }
      });

      return {
        done,
        async submitToolResult() {},
      };
    },
    async doStop() {
      return {
        data: {},
        harnessId: "contract-test",
        specificationVersion: "harness-v1",
        type: "resume-session",
      };
    },
    async doSuspendTurn() {
      return {
        data: {},
        harnessId: "contract-test",
        specificationVersion: "harness-v1",
        type: "continue-turn",
      };
    },
    isResume: false,
    sessionId: "contract-test",
  };

  const harness: HarnessAgentAdapter = {
    builtinTools: {},
    async doStart({ abortSignal }) {
      receivedStartSignal = abortSignal;

      return session;
    },
    harnessId: "contract-test",
    specificationVersion: "harness-v1",
  };

  const adapter: ExecutionHarnessAdapter = {
    harness,
    provider: "contract-test",
    sandboxEnvironment: {},
  };

  const startController = new AbortController();

  // SAFETY: This isolated SDK fixture is used only through the methods supplied below; no real session is created.
  const started = await adapter.harness.doStart({
    abortSignal: startController.signal,
  } as never);

  assert.equal(receivedStartSignal, startController.signal);

  const turnController = new AbortController();

  const control = await started.doPromptTurn({
    abortSignal: turnController.signal,
    emit: (part) => streamed.push(part),
    prompt: "common request",
    skills: [],
    tools: [],
  });

  turnController.abort(new Error("cancelled by caller"));

  await assert.rejects(Promise.resolve(control.done), /cancelled by caller/u);
  assert.equal(receivedPrompt, "common request");
  assert.deepEqual(streamed, [
    { id: "answer", type: "text-start" },
    { delta: "translated", id: "answer", type: "text-delta" },
    { id: "answer", type: "text-end" },
  ]);
});
