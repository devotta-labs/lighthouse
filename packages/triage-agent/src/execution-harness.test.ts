import assert from "node:assert/strict"
import test from "node:test"

import type {
  HarnessAgentAdapter,
  HarnessAgentAdapterSession,
  HarnessAgentStreamPart,
} from "@ai-sdk/harness/agent"

import {
  createExecutionHarnessAdapter,
  ExecutionHarnessConfigurationError,
  type ExecutionHarnessAdapter,
  resolveExecutionHarnessConfig,
  toClaudeCodeHarnessSettings,
  toCodexHarnessSettings,
} from "./execution-harness.ts"

test("defaults to the backward-compatible Claude Code configuration", () => {
  const config = resolveExecutionHarnessConfig({
    CLAUDE_CODE_OAUTH_TOKEN: "claude-test-token",
  })

  assert.deepEqual(config, {
    provider: "claude-code",
    oauthToken: "claude-test-token",
    reasoningEffort: "medium",
  })
  assert.deepEqual(
    config.provider === "claude-code"
      ? toClaudeCodeHarnessSettings(config)
      : undefined,
    {
      model: "claude-opus-5",
      auth: { anthropic: {} },
    }
  )
})

test("selects Codex and translates model, effort, auth, and skills", () => {
  const config = resolveExecutionHarnessConfig({
    TRIAGE_HARNESS_PROVIDER: "codex",
    TRIAGE_HARNESS_MODEL: "codex-test-model",
    TRIAGE_HARNESS_REASONING_EFFORT: "high",
    CODEX_ACCESS_TOKEN: "codex-test-token",
    VERCEL_OIDC_TOKEN: "sandbox-test-token",
  })

  assert.deepEqual(config, {
    provider: "codex",
    accessToken: "codex-test-token",
    model: "codex-test-model",
    reasoningEffort: "high",
  })
  assert.deepEqual(
    config.provider === "codex" ? toCodexHarnessSettings(config) : undefined,
    {
      model: "codex-test-model",
      reasoningEffort: "high",
      auth: {
        openai: {
          apiKey: "",
          baseUrl: "",
          organization: "",
          project: "",
        },
      },
    }
  )

  const adapter = createExecutionHarnessAdapter(config)
  assert.equal(adapter.provider, "codex")
  assert.equal(adapter.harness.harnessId, "codex")
  assert.deepEqual(adapter.sandboxEnvironment, {
    CODEX_ACCESS_TOKEN: "codex-test-token",
  })
  assert.deepEqual(
    adapter.additionalSkills?.map((skill) => skill.name),
    ["agent-browser"]
  )
})

test("the pinned Codex resolver cannot forward host API or Gateway auth", async () => {
  const environmentNames = [
    "OPENAI_API_KEY",
    "CODEX_API_KEY",
    "OPENAI_BASE_URL",
    "OPENAI_ORGANIZATION",
    "OPENAI_PROJECT",
    "AI_GATEWAY_API_KEY",
    "VERCEL_OIDC_TOKEN",
  ] as const
  const previousEnvironment = Object.fromEntries(
    environmentNames.map((name) => [name, process.env[name]])
  )
  for (const name of environmentNames) {
    process.env[name] = `must-not-reach-codex-${name}`
  }

  let bridgeEnvironment: Record<string, string> | undefined
  const stopBeforeBridgeStart = new Error("captured bridge environment")
  const fakeSandbox = {
    id: "codex-auth-resolver-test",
    defaultWorkingDirectory: "/tmp/codex-auth-resolver-test",
    ports: [4000],
    restricted() {
      return this
    },
    async run() {
      return { exitCode: 0, stdout: "", stderr: "" }
    },
    async writeTextFile() {},
    async spawn({ env }: { env?: Record<string, string> }) {
      bridgeEnvironment = env
      throw stopBeforeBridgeStart
    },
  }

  try {
    const adapter = createExecutionHarnessAdapter({
      provider: "codex",
      accessToken: "codex-test-token",
      reasoningEffort: "medium",
    })

    await assert.rejects(
      Promise.resolve(
        adapter.harness.doStart({
          sessionId: "codex-auth-resolver-test",
          sandboxSession: fakeSandbox,
          sessionWorkDir: "/tmp/codex-auth-resolver-test/work",
        } as never)
      ),
      (error: unknown) => error === stopBeforeBridgeStart
    )

    assert.ok(bridgeEnvironment)
    for (const name of environmentNames) {
      assert.equal(
        bridgeEnvironment[name],
        undefined,
        `${name} reached the Codex bridge`
      )
    }
  } finally {
    for (const name of environmentNames) {
      const previous = previousEnvironment[name]
      if (previous == null) {
        delete process.env[name]
      } else {
        process.env[name] = previous
      }
    }
  }
})

test("rejects unknown providers and provider-specific missing credentials", () => {
  assert.throws(
    () =>
      resolveExecutionHarnessConfig({
        TRIAGE_HARNESS_PROVIDER: "unknown",
      }),
    (error: unknown) =>
      error instanceof ExecutionHarnessConfigurationError &&
      /Unsupported TRIAGE_HARNESS_PROVIDER/.test(error.message)
  )

  assert.throws(
    () =>
      resolveExecutionHarnessConfig({
        TRIAGE_HARNESS_PROVIDER: "codex",
      }),
    (error: unknown) =>
      error instanceof ExecutionHarnessConfigurationError &&
      /CODEX_ACCESS_TOKEN is not configured/.test(error.message)
  )
})

for (const apiKeyName of [
  "OPENAI_API_KEY",
  "CODEX_API_KEY",
  "AI_GATEWAY_API_KEY",
] as const) {
  test(`rejects ${apiKeyName} instead of falling back to API billing`, () => {
    assert.throws(
      () =>
        resolveExecutionHarnessConfig({
          TRIAGE_HARNESS_PROVIDER: "codex",
          CODEX_ACCESS_TOKEN: "codex-test-token",
          [apiKeyName]: "must-not-be-used",
        }),
      (error: unknown) =>
        error instanceof ExecutionHarnessConfigurationError &&
        error.message.includes(`refuses ${apiKeyName}`) &&
        !error.message.includes("must-not-be-used")
    )
  })
}

test("the adapter contract preserves request, stream, and cancellation semantics", async () => {
  const streamed: HarnessAgentStreamPart[] = []
  let receivedPrompt: unknown
  let receivedStartSignal: AbortSignal | undefined

  const session: HarnessAgentAdapterSession = {
    sessionId: "contract-test",
    isResume: false,
    async doPromptTurn({ prompt, emit, abortSignal }) {
      receivedPrompt = prompt
      emit({ type: "text-start", id: "answer" })
      emit({ type: "text-delta", id: "answer", delta: "translated" })
      emit({ type: "text-end", id: "answer" })

      const done = new Promise<void>((resolve, reject) => {
        if (!abortSignal) {
          resolve()
          return
        }
        const rejectAbort = () =>
          reject(abortSignal.reason ?? new Error("cancelled"))
        if (abortSignal.aborted) {
          rejectAbort()
        } else {
          abortSignal.addEventListener("abort", rejectAbort, { once: true })
        }
      })

      return {
        async submitToolResult() {},
        done,
      }
    },
    async doContinueTurn() {
      throw new Error("not used")
    },
    async doCompact() {},
    async doSuspendTurn() {
      return {
        type: "continue-turn",
        harnessId: "contract-test",
        specificationVersion: "harness-v1",
        data: {},
      }
    },
    async doDetach() {
      return {
        type: "resume-session",
        harnessId: "contract-test",
        specificationVersion: "harness-v1",
        data: {},
      }
    },
    async doStop() {
      return {
        type: "resume-session",
        harnessId: "contract-test",
        specificationVersion: "harness-v1",
        data: {},
      }
    },
    async doDestroy() {},
  }

  const harness: HarnessAgentAdapter = {
    specificationVersion: "harness-v1",
    harnessId: "contract-test",
    builtinTools: {},
    async doStart({ abortSignal }) {
      receivedStartSignal = abortSignal
      return session
    },
  }
  const adapter: ExecutionHarnessAdapter = {
    provider: "contract-test",
    harness,
    sandboxEnvironment: {},
  }

  const startController = new AbortController()
  const started = await adapter.harness.doStart({
    abortSignal: startController.signal,
  } as never)
  assert.equal(receivedStartSignal, startController.signal)

  const turnController = new AbortController()
  const control = await started.doPromptTurn({
    prompt: "common request",
    abortSignal: turnController.signal,
    emit: (part) => streamed.push(part),
  })
  turnController.abort(new Error("cancelled by caller"))

  await assert.rejects(Promise.resolve(control.done), /cancelled by caller/)
  assert.equal(receivedPrompt, "common request")
  assert.deepEqual(streamed, [
    { type: "text-start", id: "answer" },
    { type: "text-delta", id: "answer", delta: "translated" },
    { type: "text-end", id: "answer" },
  ])
})
