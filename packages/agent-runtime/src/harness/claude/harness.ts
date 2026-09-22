import type { ClaudeCodeHarnessSettings } from "@ai-sdk/harness-claude-code";
import { createClaudeCode } from "@ai-sdk/harness-claude-code";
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

export const resolveClaudeCodeHarnessConfig = (
  environment: Environment,
  variables: HarnessEnvironmentVariables
): ClaudeCodeExecutionHarnessConfig => {
  const parsed = parseHarnessEnvironment(
    z.object({
      model: environmentSetting,
      oauthToken: environmentSetting.pipe(
        z.string({
          error: "CLAUDE_CODE_OAUTH_TOKEN is not configured on the server.",
        })
      ),
      reasoningEffort: reasoningEffortSetting(variables.reasoningEffort),
    }),
    {
      model: environment[variables.model],
      oauthToken: environment.CLAUDE_CODE_OAUTH_TOKEN,
      reasoningEffort: environment[variables.reasoningEffort],
    }
  );

  const config: ClaudeCodeExecutionHarnessConfig = {
    oauthToken: parsed.oauthToken,
    provider: "claude-code",
    reasoningEffort: parsed.reasoningEffort,
  };

  if (parsed.model) {
    return { ...config, model: parsed.model };
  }

  return config;
};

export const toClaudeCodeHarnessSettings = (): ClaudeCodeHarnessSettings => ({
  auth: "direct",
});

export const createClaudeCodeHarnessAdapter = (
  config: ClaudeCodeExecutionHarnessConfig
): ExecutionHarnessAdapter<ClaudeCodeHarness> => ({
  harness: createClaudeCode(toClaudeCodeHarnessSettings()),
  model: config.model ?? DEFAULT_CLAUDE_CODE_MODEL,
  provider: config.provider,
  sandboxEnvironment: {
    CLAUDE_CODE_EFFORT_LEVEL: config.reasoningEffort,
    CLAUDE_CODE_OAUTH_TOKEN: config.oauthToken,
  },
});

export const claudeCodeExecutionHarness: ExecutionHarnessDefinition<
  ClaudeCodeExecutionHarnessConfig,
  ClaudeCodeHarness
> = {
  createAdapter: createClaudeCodeHarnessAdapter,
  resolveConfig: resolveClaudeCodeHarnessConfig,
};
