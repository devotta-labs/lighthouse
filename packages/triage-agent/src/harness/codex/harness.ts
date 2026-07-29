import { createCodex, type CodexHarnessSettings } from "@ai-sdk/harness-codex"
import { z } from "zod"

import { agentBrowserSkill } from "../../skills/agent-browser.ts"
import {
  environmentSetting,
  parseHarnessEnvironment,
  reasoningEffortSetting,
} from "../environment.ts"
import type {
  Environment,
  ExecutionHarnessAdapter,
  ExecutionHarnessDefinition,
  ExecutionHarnessReasoningEffort,
} from "../types.ts"
import { transformHarnessUsageForWorkflow } from "../workflow-usage.ts"

export const DEFAULT_CODEX_MODEL = "gpt-5.6-sol"

export type CodexHarness = ReturnType<typeof createCodex>

export type CodexExecutionHarnessConfig = {
  readonly provider: "codex"
  readonly model?: string
  readonly reasoningEffort: ExecutionHarnessReasoningEffort
}

const subscriptionBillingOnly = (name: string) =>
  environmentSetting.pipe(
    z.undefined({
      error: `Codex refuses ${name}; Codex runs must use ChatGPT-managed subscription authentication, never API-key or AI Gateway billing.`,
    })
  )

const codexEnvironment = z.object({
  OPENAI_API_KEY: subscriptionBillingOnly("OPENAI_API_KEY"),
  CODEX_API_KEY: subscriptionBillingOnly("CODEX_API_KEY"),
  AI_GATEWAY_API_KEY: subscriptionBillingOnly("AI_GATEWAY_API_KEY"),
  TRIAGE_HARNESS_MODEL: environmentSetting,
  TRIAGE_HARNESS_REASONING_EFFORT: reasoningEffortSetting,
})

export function resolveCodexHarnessConfig(
  environment: Environment
): CodexExecutionHarnessConfig {
  const parsed = parseHarnessEnvironment(codexEnvironment, environment)
  return {
    provider: "codex",
    ...(parsed.TRIAGE_HARNESS_MODEL
      ? { model: parsed.TRIAGE_HARNESS_MODEL }
      : {}),
    reasoningEffort: parsed.TRIAGE_HARNESS_REASONING_EFFORT,
  }
}

export function toCodexHarnessSettings(
  config: CodexExecutionHarnessConfig
): CodexHarnessSettings {
  return {
    model: config.model ?? DEFAULT_CODEX_MODEL,
    reasoningEffort: config.reasoningEffort,
    // Explicit empty values prevent the upstream adapter from auto-detecting
    // API keys, custom OpenAI endpoints, or AI Gateway credentials on the host.
    // Subscription auth is provisioned as CODEX_HOME/auth.json in the sandbox.
    auth: {
      openai: {
        apiKey: "",
        baseUrl: "",
        organization: "",
        project: "",
      },
    },
  }
}

export function createCodexHarnessAdapter(
  config: CodexExecutionHarnessConfig
): ExecutionHarnessAdapter<CodexHarness> {
  return {
    provider: config.provider,
    harness: createCodex(toCodexHarnessSettings(config)),
    sandboxEnvironment: {},
    // The Codex harness does not discover project skills.
    // Inject the browser discovery stub through the typed harness contract.
    additionalSkills: [agentBrowserSkill],
    workflowUsageTransformer: (usage) =>
      transformHarnessUsageForWorkflow(config.provider, usage),
  }
}

export const codexExecutionHarness: ExecutionHarnessDefinition<
  CodexExecutionHarnessConfig,
  CodexHarness
> = {
  resolveConfig: resolveCodexHarnessConfig,
  createAdapter: createCodexHarnessAdapter,
}
