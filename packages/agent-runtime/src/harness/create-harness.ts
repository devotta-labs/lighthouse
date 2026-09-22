import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

import type {
  ClaudeCodeExecutionHarnessConfig,
  ClaudeCodeHarness,
} from "./claude/harness.ts";
import {
  claudeCodeExecutionHarness,
  DEFAULT_CLAUDE_CODE_MODEL,
} from "./claude/harness.ts";
import type {
  CodexExecutionHarnessConfig,
  CodexHarness,
} from "./codex/harness.ts";
import { codexExecutionHarness, DEFAULT_CODEX_MODEL } from "./codex/harness.ts";
import type {
  Environment,
  ExecutionHarnessAdapter,
  ExecutionHarnessDefinition,
  ExecutionHarnessReasoningEffort,
  HarnessEnvironmentVariables,
} from "./types.ts";
import { ExecutionHarnessConfigurationError } from "./types.ts";

export const EXECUTION_HARNESS_PROVIDERS = ["claude-code", "codex"] as const;

export type ExecutionHarnessProvider =
  (typeof EXECUTION_HARNESS_PROVIDERS)[number];

export interface ExecutionHarnessConfigByProvider {
  "claude-code": ClaudeCodeExecutionHarnessConfig;
  codex: CodexExecutionHarnessConfig;
}

export interface ExecutionHarnessByProvider {
  "claude-code": ClaudeCodeHarness;
  codex: CodexHarness;
}

export type ExecutionHarnessConfig =
  ExecutionHarnessConfigByProvider[ExecutionHarnessProvider];

export type SupportedExecutionHarnessAdapter =
  | ExecutionHarnessAdapter<ClaudeCodeHarness>
  | ExecutionHarnessAdapter<CodexHarness>;

export interface ExecutionHarnessIdentity {
  model: string;
  provider: ExecutionHarnessProvider;
  reasoningEffort: ExecutionHarnessReasoningEffort;
}

export interface ExecutionHarnessOptions {
  readonly additionalSkills?: Partial<
    Record<ExecutionHarnessProvider, readonly HarnessAgentSkill[]>
  >;
  readonly environmentVariables?: HarnessEnvironmentVariables;
}

export const DEFAULT_HARNESS_ENVIRONMENT_VARIABLES: HarnessEnvironmentVariables =
  {
    model: "AGENT_HARNESS_MODEL",
    reasoningEffort: "AGENT_HARNESS_REASONING_EFFORT",
  };

const executionHarnesses: ExecutionHarnessesContract = {
  "claude-code": claudeCodeExecutionHarness,
  codex: codexExecutionHarness,
};

const executionHarnessFor = <Provider extends ExecutionHarnessProvider>(
  provider: Provider
) => {
  const definition = executionHarnesses[provider];

  if (!definition) {
    throw new ExecutionHarnessConfigurationError(
      `Unsupported execution harness ${JSON.stringify(provider)}. Expected ${EXECUTION_HARNESS_PROVIDERS.join(" or ")}.`
    );
  }

  return definition;
};

const addSkills = <Provider extends ExecutionHarnessProvider>(
  adapter: ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]>,
  provider: Provider,
  options: ExecutionHarnessOptions
): ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]> => {
  const skills = options.additionalSkills?.[provider] ?? [];

  if (skills.length === 0) {
    return adapter;
  }

  return {
    ...adapter,
    additionalSkills: [...(adapter.additionalSkills ?? []), ...skills],
  };
};

export const resolveExecutionHarnessConfig = <
  Provider extends ExecutionHarnessProvider,
>(
  provider: Provider,
  environment: Environment = process.env,
  options: ExecutionHarnessOptions = {}
): ExecutionHarnessConfigByProvider[Provider] =>
  executionHarnessFor(provider).resolveConfig(
    environment,
    options.environmentVariables ?? DEFAULT_HARNESS_ENVIRONMENT_VARIABLES
  );

export const createExecutionHarnessAdapter = <
  Provider extends ExecutionHarnessProvider,
>(
  config: ExecutionHarnessConfigByProvider[Provider] & { provider: Provider },
  options: ExecutionHarnessOptions = {}
): ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]> => {
  const adapter = executionHarnessFor(config.provider).createAdapter(config);

  return addSkills(adapter, config.provider, options);
};

export const createExecutionHarness = <
  Provider extends ExecutionHarnessProvider,
>(
  provider: Provider,
  environment: Environment = process.env,
  options: ExecutionHarnessOptions = {}
): ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]> => {
  const definition = executionHarnessFor(provider);

  const adapter = definition.createAdapter(
    definition.resolveConfig(
      environment,
      options.environmentVariables ?? DEFAULT_HARNESS_ENVIRONMENT_VARIABLES
    )
  );

  return addSkills(adapter, provider, options);
};

export const resolveExecutionHarnessIdentity = (
  provider: ExecutionHarnessProvider,
  environment: Environment = process.env,
  options: ExecutionHarnessOptions = {}
): ExecutionHarnessIdentity => {
  const config = resolveExecutionHarnessConfig(provider, environment, options);

  return {
    model:
      config.model ??
      (provider === "claude-code"
        ? DEFAULT_CLAUDE_CODE_MODEL
        : DEFAULT_CODEX_MODEL),
    provider,
    reasoningEffort: config.reasoningEffort,
  };
};

type ExecutionHarnessesContract = {
  [Provider in ExecutionHarnessProvider]: ExecutionHarnessDefinition<
    ExecutionHarnessConfigByProvider[Provider],
    ExecutionHarnessByProvider[Provider]
  >;
};
