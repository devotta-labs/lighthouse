import {
  type ClaudeCodeExecutionHarnessConfig,
  type ClaudeCodeHarness,
  claudeCodeExecutionHarness,
  DEFAULT_CLAUDE_CODE_MODEL,
} from "./claude/harness.ts";
import {
  type CodexExecutionHarnessConfig,
  type CodexHarness,
  codexExecutionHarness,
  DEFAULT_CODEX_MODEL,
} from "./codex/harness.ts";
import {
  type Environment,
  type ExecutionHarnessAdapter,
  ExecutionHarnessConfigurationError,
  type ExecutionHarnessDefinition,
  type ExecutionHarnessReasoningEffort,
} from "./types.ts";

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

const executionHarnesses: {
  [Provider in ExecutionHarnessProvider]: ExecutionHarnessDefinition<
    ExecutionHarnessConfigByProvider[Provider],
    ExecutionHarnessByProvider[Provider]
  >;
} = {
  "claude-code": claudeCodeExecutionHarness,
  codex: codexExecutionHarness,
};

function executionHarnessFor<Provider extends ExecutionHarnessProvider>(
  provider: Provider
) {
  const definition = executionHarnesses[provider];
  if (!definition) {
    throw new ExecutionHarnessConfigurationError(
      `Unsupported execution harness ${JSON.stringify(provider)}. Expected ${EXECUTION_HARNESS_PROVIDERS.join(" or ")}.`
    );
  }
  return definition;
}

export function resolveExecutionHarnessConfig<
  Provider extends ExecutionHarnessProvider,
>(
  provider: Provider,
  environment: Environment = process.env
): ExecutionHarnessConfigByProvider[Provider] {
  return executionHarnessFor(provider).resolveConfig(environment);
}

export function createExecutionHarnessAdapter<
  Provider extends ExecutionHarnessProvider,
>(
  config: ExecutionHarnessConfigByProvider[Provider] & { provider: Provider }
): ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]> {
  return executionHarnessFor(config.provider).createAdapter(config);
}

export function createExecutionHarness<
  Provider extends ExecutionHarnessProvider,
>(
  provider: Provider,
  environment: Environment = process.env
): ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]> {
  const definition = executionHarnessFor(provider);
  return definition.createAdapter(definition.resolveConfig(environment));
}

export function resolveExecutionHarnessIdentity(
  provider: ExecutionHarnessProvider,
  environment: Environment = process.env
): ExecutionHarnessIdentity {
  const config = resolveExecutionHarnessConfig(provider, environment);
  return {
    model:
      config.model ??
      (provider === "claude-code"
        ? DEFAULT_CLAUDE_CODE_MODEL
        : DEFAULT_CODEX_MODEL),
    provider,
    reasoningEffort: config.reasoningEffort,
  };
}
