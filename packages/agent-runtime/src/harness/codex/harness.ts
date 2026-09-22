import type { CodexHarnessSettings } from "@ai-sdk/harness-codex";
import { createCodex } from "@ai-sdk/harness-codex";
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

export const DEFAULT_CODEX_MODEL = "gpt-5.6-sol";

export type CodexHarness = ReturnType<typeof createCodex>;

export interface CodexExecutionHarnessConfig {
  readonly model?: string;
  readonly provider: "codex";
  readonly reasoningEffort: ExecutionHarnessReasoningEffort;
}

const subscriptionBillingOnly = (name: string) =>
  environmentSetting.pipe(
    z.undefined({
      error: `Codex refuses ${name}; Codex runs must use ChatGPT-managed subscription authentication, never API-key or AI Gateway billing.`,
    })
  );

export const resolveCodexHarnessConfig = (
  environment: Environment,
  variables: HarnessEnvironmentVariables
): CodexExecutionHarnessConfig => {
  const parsed = parseHarnessEnvironment(
    z.object({
      aiGatewayApiKey: subscriptionBillingOnly("AI_GATEWAY_API_KEY"),
      codexApiKey: subscriptionBillingOnly("CODEX_API_KEY"),
      model: environmentSetting,
      openaiApiKey: subscriptionBillingOnly("OPENAI_API_KEY"),
      reasoningEffort: reasoningEffortSetting(variables.reasoningEffort),
    }),
    {
      aiGatewayApiKey: environment.AI_GATEWAY_API_KEY,
      codexApiKey: environment.CODEX_API_KEY,
      model: environment[variables.model],
      openaiApiKey: environment.OPENAI_API_KEY,
      reasoningEffort: environment[variables.reasoningEffort],
    }
  );

  const config: CodexExecutionHarnessConfig = {
    provider: "codex",
    reasoningEffort: parsed.reasoningEffort,
  };

  if (parsed.model) {
    return { ...config, model: parsed.model };
  }

  return config;
};

export const toCodexHarnessSettings = (
  config: CodexExecutionHarnessConfig
): CodexHarnessSettings => ({
  // An explicit empty auth environment prevents the upstream adapter from
  // auto-detecting API keys, custom OpenAI endpoints, or AI Gateway
  // credentials on the host. Subscription auth is provisioned as
  // CODEX_HOME/auth.json in the sandbox.
  auth: {},
  reasoningEffort: config.reasoningEffort,
});

export const createCodexHarnessAdapter = (
  config: CodexExecutionHarnessConfig
): ExecutionHarnessAdapter<CodexHarness> => ({
  harness: createCodex(toCodexHarnessSettings(config)),
  model: config.model ?? DEFAULT_CODEX_MODEL,
  provider: config.provider,
  sandboxEnvironment: {},
});

export const codexExecutionHarness: ExecutionHarnessDefinition<
  CodexExecutionHarnessConfig,
  CodexHarness
> = {
  createAdapter: createCodexHarnessAdapter,
  resolveConfig: resolveCodexHarnessConfig,
};
