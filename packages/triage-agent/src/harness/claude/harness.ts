import {
  type ClaudeCodeHarnessSettings,
  createClaudeCode,
} from "@ai-sdk/harness-claude-code";
import { z } from "zod";

import {
  environmentSetting,
  parseHarnessEnvironment,
  reasoningEffortSetting,
} from "../environment.ts";
import type {
  Environment,
  ExecutionHarnessAdapter,
  ExecutionHarnessDefinition,
  ExecutionHarnessReasoningEffort,
} from "../types.ts";

export const DEFAULT_CLAUDE_CODE_MODEL = "claude-opus-5";

export type ClaudeCodeHarness = ReturnType<typeof createClaudeCode>;

export interface ClaudeCodeExecutionHarnessConfig {
  readonly model?: string;
  readonly oauthToken: string;
  readonly provider: "claude-code";
  readonly reasoningEffort: ExecutionHarnessReasoningEffort;
}

const claudeCodeEnvironment = z.object({
  CLAUDE_CODE_OAUTH_TOKEN: environmentSetting.pipe(
    z.string({
      error: "CLAUDE_CODE_OAUTH_TOKEN is not configured on the server.",
    })
  ),
  TRIAGE_HARNESS_MODEL: environmentSetting,
  TRIAGE_HARNESS_REASONING_EFFORT: reasoningEffortSetting,
});

export function resolveClaudeCodeHarnessConfig(
  environment: Environment
): ClaudeCodeExecutionHarnessConfig {
  const parsed = parseHarnessEnvironment(claudeCodeEnvironment, environment);
  return {
    oauthToken: parsed.CLAUDE_CODE_OAUTH_TOKEN,
    provider: "claude-code",
    ...(parsed.TRIAGE_HARNESS_MODEL
      ? { model: parsed.TRIAGE_HARNESS_MODEL }
      : {}),
    reasoningEffort: parsed.TRIAGE_HARNESS_REASONING_EFFORT,
  };
}

export function toClaudeCodeHarnessSettings(
  config: ClaudeCodeExecutionHarnessConfig
): ClaudeCodeHarnessSettings {
  return {
    auth: { anthropic: {} },
    model: config.model ?? DEFAULT_CLAUDE_CODE_MODEL,
  };
}

export function createClaudeCodeHarnessAdapter(
  config: ClaudeCodeExecutionHarnessConfig
): ExecutionHarnessAdapter<ClaudeCodeHarness> {
  return {
    harness: createClaudeCode(toClaudeCodeHarnessSettings(config)),
    provider: config.provider,
    sandboxEnvironment: {
      CLAUDE_CODE_EFFORT_LEVEL: config.reasoningEffort,
      CLAUDE_CODE_OAUTH_TOKEN: config.oauthToken,
    },
  };
}

export const claudeCodeExecutionHarness: ExecutionHarnessDefinition<
  ClaudeCodeExecutionHarnessConfig,
  ClaudeCodeHarness
> = {
  createAdapter: createClaudeCodeHarnessAdapter,
  resolveConfig: resolveClaudeCodeHarnessConfig,
};
