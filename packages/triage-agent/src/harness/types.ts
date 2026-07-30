import type {
  HarnessAgentAdapter,
  HarnessAgentSkill,
} from "@ai-sdk/harness/agent"

import type { WorkflowUsageTransformer } from "./workflow-usage.ts"

export type ExecutionHarnessReasoningEffort = "low" | "medium" | "high"

export interface ExecutionHarnessAdapter<
  THarness extends HarnessAgentAdapter = HarnessAgentAdapter,
> {
  readonly provider: string
  readonly harness: THarness
  readonly sandboxEnvironment: Readonly<Record<string, string>>
  readonly additionalSkills?: ReadonlyArray<HarnessAgentSkill>
  readonly workflowUsageTransformer?: WorkflowUsageTransformer
}

export interface ExecutionHarnessDefinition<
  TConfig,
  THarness extends HarnessAgentAdapter = HarnessAgentAdapter,
> {
  readonly resolveConfig: (environment: Environment) => TConfig
  readonly createAdapter: (config: TConfig) => ExecutionHarnessAdapter<THarness>
}

export type Environment = Readonly<Record<string, string | undefined>>

export class ExecutionHarnessConfigurationError extends Error {
  override readonly name = "ExecutionHarnessConfigurationError"
}
