import type {
  HarnessAgentAdapter,
  HarnessAgentSkill,
} from "@ai-sdk/harness/agent";

export type ExecutionHarnessReasoningEffort = "low" | "medium" | "high";

export interface ExecutionHarnessAdapter<
  THarness extends HarnessAgentAdapter = HarnessAgentAdapter,
> {
  readonly additionalSkills?: readonly HarnessAgentSkill[];
  readonly harness: THarness;
  readonly model?: string;
  readonly provider: string;
  readonly sandboxEnvironment: Readonly<Record<string, string>>;
}

export interface ExecutionHarnessDefinition<
  TConfig,
  THarness extends HarnessAgentAdapter = HarnessAgentAdapter,
> {
  readonly createAdapter: (
    config: TConfig
  ) => ExecutionHarnessAdapter<THarness>;
  readonly resolveConfig: (
    environment: Environment,
    variables: HarnessEnvironmentVariables
  ) => TConfig;
}

export interface HarnessEnvironmentVariables {
  readonly model: string;
  readonly reasoningEffort: string;
}

export type Environment = Readonly<Record<string, string | undefined>>;

export class ExecutionHarnessConfigurationError extends Error {
  override readonly name = "ExecutionHarnessConfigurationError";
}
