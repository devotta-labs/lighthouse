import {
  createClaudeCode,
  type ClaudeCodeHarnessSettings,
} from "@ai-sdk/harness-claude-code"
import { z } from "zod"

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

export const DEFAULT_CLAUDE_CODE_MODEL = "claude-opus-5"

export type ClaudeCodeHarness = ReturnType<typeof createClaudeCode>

export type ClaudeCodeExecutionHarnessConfig = {
  readonly provider: "claude-code"
  readonly oauthToken: string
  readonly model?: string
  readonly reasoningEffort: ExecutionHarnessReasoningEffort
}

const claudeCodeEnvironment = z.object({
  CLAUDE_CODE_OAUTH_TOKEN: environmentSetting.pipe(
    z.string({
      error: "CLAUDE_CODE_OAUTH_TOKEN is not configured on the server.",
    })
  ),
  TRIAGE_HARNESS_MODEL: environmentSetting,
  TRIAGE_HARNESS_REASONING_EFFORT: reasoningEffortSetting,
})

export function resolveClaudeCodeHarnessConfig(
  environment: Environment
): ClaudeCodeExecutionHarnessConfig {
  const parsed = parseHarnessEnvironment(claudeCodeEnvironment, environment)
  return {
    provider: "claude-code",
    oauthToken: parsed.CLAUDE_CODE_OAUTH_TOKEN,
    ...(parsed.TRIAGE_HARNESS_MODEL
      ? { model: parsed.TRIAGE_HARNESS_MODEL }
      : {}),
    reasoningEffort: parsed.TRIAGE_HARNESS_REASONING_EFFORT,
  }
}

export function toClaudeCodeHarnessSettings(
  config: ClaudeCodeExecutionHarnessConfig
): ClaudeCodeHarnessSettings {
  return {
    model: config.model ?? DEFAULT_CLAUDE_CODE_MODEL,
    auth: { anthropic: {} },
  }
}

export function createClaudeCodeHarnessAdapter(
  config: ClaudeCodeExecutionHarnessConfig
): ExecutionHarnessAdapter<ClaudeCodeHarness> {
  return {
    provider: config.provider,
    harness: createClaudeCode(toClaudeCodeHarnessSettings(config)),
    sandboxEnvironment: {
      CLAUDE_CODE_OAUTH_TOKEN: config.oauthToken,
      CLAUDE_CODE_EFFORT_LEVEL: config.reasoningEffort,
    },
    workflowUsageTransformer: (usage) =>
      transformHarnessUsageForWorkflow(config.provider, usage),
  }
}

export const claudeCodeExecutionHarness: ExecutionHarnessDefinition<
  ClaudeCodeExecutionHarnessConfig,
  ClaudeCodeHarness
> = {
  resolveConfig: resolveClaudeCodeHarnessConfig,
  createAdapter: createClaudeCodeHarnessAdapter,
}
