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
  HarnessEnvironmentVariables,
} from "../types.ts";

export const DEFAULT_CLAUDE_CODE_MODEL = "claude-opus-5";

export type ClaudeCodeHarness = ReturnType<typeof createClaudeCode>;

export interface ClaudeCodeExecutionHarnessConfig {
  readonly model?: string;
  readonly oauthToken: string;
  readonly provider: "claude-code";
  readonly reasoningEffort: ExecutionHarnessReasoningEffort;
}

export function resolveClaudeCodeHarnessConfig(
  environment: Environment,
  variables: HarnessEnvironmentVariables
): ClaudeCodeExecutionHarnessConfig {
  const parsed = parseHarnessEnvironment(
    z.object({
      oauthToken: environmentSetting.pipe(
        z.string({
          error: "CLAUDE_CODE_OAUTH_TOKEN is not configured on the server.",
        })
      ),
      model: environmentSetting,
      reasoningEffort: reasoningEffortSetting(variables.reasoningEffort),
    }),
    {
      model: environment[variables.model],
      oauthToken: environment.CLAUDE_CODE_OAUTH_TOKEN,
      reasoningEffort: environment[variables.reasoningEffort],
    }
  );
  return {
    oauthToken: parsed.oauthToken,
    provider: "claude-code",
    ...(parsed.model ? { model: parsed.model } : {}),
    reasoningEffort: parsed.reasoningEffort,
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
