import {
  createExecutionHarness as createSharedExecutionHarness,
  createExecutionHarnessAdapter as createSharedExecutionHarnessAdapter,
  type Environment,
  type ExecutionHarnessAdapter,
  type ExecutionHarnessByProvider,
  type ExecutionHarnessConfigByProvider,
  type ExecutionHarnessIdentity,
  type ExecutionHarnessProvider,
  resolveExecutionHarnessConfig as resolveSharedExecutionHarnessConfig,
  resolveExecutionHarnessIdentity as resolveSharedExecutionHarnessIdentity,
} from "@workspace/agent-runtime";

import { agentBrowserSkill } from "../skills/agent-browser.ts";

const TRIAGE_HARNESS_OPTIONS = {
  additionalSkills: { codex: [agentBrowserSkill] },
  environmentVariables: {
    model: "TRIAGE_HARNESS_MODEL",
    reasoningEffort: "TRIAGE_HARNESS_REASONING_EFFORT",
  },
} as const;

export function resolveExecutionHarnessConfig<
  Provider extends ExecutionHarnessProvider,
>(
  provider: Provider,
  environment: Environment = process.env
): ExecutionHarnessConfigByProvider[Provider] {
  return resolveSharedExecutionHarnessConfig(
    provider,
    environment,
    TRIAGE_HARNESS_OPTIONS
  );
}

export function createExecutionHarnessAdapter<
  Provider extends ExecutionHarnessProvider,
>(
  config: ExecutionHarnessConfigByProvider[Provider] & { provider: Provider }
): ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]> {
  return createSharedExecutionHarnessAdapter<Provider>(
    config,
    TRIAGE_HARNESS_OPTIONS
  );
}

export function createExecutionHarness<
  Provider extends ExecutionHarnessProvider,
>(
  provider: Provider,
  environment: Environment = process.env
): ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]> {
  return createSharedExecutionHarness(
    provider,
    environment,
    TRIAGE_HARNESS_OPTIONS
  );
}

export function resolveExecutionHarnessIdentity(
  provider: ExecutionHarnessProvider,
  environment: Environment = process.env
): ExecutionHarnessIdentity {
  return resolveSharedExecutionHarnessIdentity(
    provider,
    environment,
    TRIAGE_HARNESS_OPTIONS
  );
}
