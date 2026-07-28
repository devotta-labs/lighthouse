import type {
  HarnessAgentAdapter,
  HarnessAgentSkill,
} from "@ai-sdk/harness/agent"
import {
  createClaudeCode,
  type ClaudeCodeHarnessSettings,
} from "@ai-sdk/harness-claude-code"
import { createCodex, type CodexHarnessSettings } from "@ai-sdk/harness-codex"

import { agentBrowserSkill } from "./skills/agent-browser.ts"

export const EXECUTION_HARNESS_PROVIDERS = ["claude-code", "codex"] as const

export type ExecutionHarnessProvider =
  (typeof EXECUTION_HARNESS_PROVIDERS)[number]

export type ExecutionHarnessReasoningEffort = "low" | "medium" | "high"

export type ClaudeCodeExecutionHarnessConfig = {
  readonly provider: "claude-code"
  readonly oauthToken: string
  readonly model?: string
  readonly reasoningEffort: ExecutionHarnessReasoningEffort
}

export type CodexExecutionHarnessConfig = {
  readonly provider: "codex"
  readonly accessToken: string
  readonly model?: string
  readonly reasoningEffort: ExecutionHarnessReasoningEffort
}

export type ExecutionHarnessConfig =
  | ClaudeCodeExecutionHarnessConfig
  | CodexExecutionHarnessConfig

export interface ExecutionHarnessAdapter<
  THarness extends HarnessAgentAdapter = HarnessAgentAdapter,
> {
  readonly provider: ExecutionHarnessProvider | (string & {})
  readonly harness: THarness
  readonly sandboxEnvironment: Readonly<Record<string, string>>
  readonly additionalSkills?: ReadonlyArray<HarnessAgentSkill>
}

export type ClaudeCodeHarness = ReturnType<typeof createClaudeCode>
export type CodexHarness = ReturnType<typeof createCodex>

export type SupportedExecutionHarnessAdapter =
  | ExecutionHarnessAdapter<ClaudeCodeHarness>
  | ExecutionHarnessAdapter<CodexHarness>

type Environment = Readonly<Record<string, string | undefined>>

const DEFAULT_PROVIDER = "claude-code" as const
const DEFAULT_CLAUDE_CODE_MODEL = "claude-opus-5"
const DEFAULT_REASONING_EFFORT: ExecutionHarnessReasoningEffort = "medium"

const API_BILLING_ENVIRONMENT_VARIABLES = [
  "OPENAI_API_KEY",
  "CODEX_API_KEY",
  "AI_GATEWAY_API_KEY",
] as const

export class ExecutionHarnessConfigurationError extends Error {
  override readonly name = "ExecutionHarnessConfigurationError"
}

function configuredValue(value: string | undefined): string | undefined {
  return value != null && value.trim().length > 0 ? value : undefined
}

function resolveReasoningEffort(
  value: string | undefined
): ExecutionHarnessReasoningEffort {
  const configured = configuredValue(value)
  if (configured == null) return DEFAULT_REASONING_EFFORT
  if (
    configured === "low" ||
    configured === "medium" ||
    configured === "high"
  ) {
    return configured
  }
  throw new ExecutionHarnessConfigurationError(
    `TRIAGE_HARNESS_REASONING_EFFORT must be one of low, medium, or high; received ${JSON.stringify(configured)}.`
  )
}

function assertNoCodexApiBilling(environment: Environment): void {
  const configuredApiKey = API_BILLING_ENVIRONMENT_VARIABLES.find(
    (name) => configuredValue(environment[name]) != null
  )
  if (configuredApiKey) {
    throw new ExecutionHarnessConfigurationError(
      `TRIAGE_HARNESS_PROVIDER=codex refuses ${configuredApiKey}; Codex runs must use ChatGPT-managed subscription authentication, never API-key or AI Gateway billing.`
    )
  }
}

export function resolveExecutionHarnessConfig(
  environment: Environment = process.env
): ExecutionHarnessConfig {
  const provider = configuredValue(environment.TRIAGE_HARNESS_PROVIDER)
  const model = configuredValue(environment.TRIAGE_HARNESS_MODEL)
  const reasoningEffort = resolveReasoningEffort(
    environment.TRIAGE_HARNESS_REASONING_EFFORT
  )

  if (provider == null || provider === "claude-code") {
    const oauthToken = configuredValue(environment.CLAUDE_CODE_OAUTH_TOKEN)
    if (!oauthToken) {
      throw new ExecutionHarnessConfigurationError(
        "CLAUDE_CODE_OAUTH_TOKEN is not configured on the server."
      )
    }
    return {
      provider: DEFAULT_PROVIDER,
      oauthToken,
      ...(model ? { model } : {}),
      reasoningEffort,
    }
  }

  if (provider === "codex") {
    assertNoCodexApiBilling(environment)
    const accessToken = configuredValue(environment.CODEX_ACCESS_TOKEN)
    if (!accessToken) {
      throw new ExecutionHarnessConfigurationError(
        "CODEX_ACCESS_TOKEN is not configured on the server. The Codex harness requires a ChatGPT Business or Enterprise access token; OpenAI API keys are intentionally unsupported."
      )
    }
    return {
      provider,
      accessToken,
      ...(model ? { model } : {}),
      reasoningEffort,
    }
  }

  throw new ExecutionHarnessConfigurationError(
    `Unsupported TRIAGE_HARNESS_PROVIDER ${JSON.stringify(provider)}. Expected ${EXECUTION_HARNESS_PROVIDERS.join(" or ")}.`
  )
}

export function toClaudeCodeHarnessSettings(
  config: ClaudeCodeExecutionHarnessConfig
): ClaudeCodeHarnessSettings {
  return {
    model: config.model ?? DEFAULT_CLAUDE_CODE_MODEL,
    auth: { anthropic: {} },
  }
}

export function toCodexHarnessSettings(
  config: CodexExecutionHarnessConfig
): CodexHarnessSettings {
  return {
    ...(config.model ? { model: config.model } : {}),
    reasoningEffort: config.reasoningEffort,
    // Explicit empty values prevent the upstream adapter from auto-detecting
    // API keys, custom OpenAI endpoints, or AI Gateway credentials on the host.
    // CODEX_ACCESS_TOKEN is inherited from the sandbox environment instead.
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

export function createExecutionHarnessAdapter(
  config: ExecutionHarnessConfig
): SupportedExecutionHarnessAdapter {
  if (config.provider === "claude-code") {
    return {
      provider: config.provider,
      harness: createClaudeCode(toClaudeCodeHarnessSettings(config)),
      sandboxEnvironment: {
        CLAUDE_CODE_OAUTH_TOKEN: config.oauthToken,
        CLAUDE_CODE_EFFORT_LEVEL: config.reasoningEffort,
      },
    }
  }

  return {
    provider: config.provider,
    harness: createCodex(toCodexHarnessSettings(config)),
    sandboxEnvironment: {
      CODEX_ACCESS_TOKEN: config.accessToken,
    },
    // Unlike Claude Code, the Codex harness does not discover project skills.
    // Inject the browser discovery stub through the typed harness contract.
    additionalSkills: [agentBrowserSkill],
  }
}

export function createExecutionHarnessFromEnvironment(
  environment: Environment = process.env
): SupportedExecutionHarnessAdapter {
  return createExecutionHarnessAdapter(
    resolveExecutionHarnessConfig(environment)
  )
}
