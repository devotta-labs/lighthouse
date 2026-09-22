import type {
  Environment,
  ExecutionHarnessAdapter,
  ExecutionHarnessByProvider,
  ExecutionHarnessConfigByProvider,
  ExecutionHarnessIdentity,
  ExecutionHarnessProvider,
} from "@workspace/agent-runtime";
import {
  createExecutionHarness as createSharedExecutionHarness,
  createExecutionHarnessAdapter as createSharedExecutionHarnessAdapter,
  resolveExecutionHarnessConfig as resolveSharedExecutionHarnessConfig,
  resolveExecutionHarnessIdentity as resolveSharedExecutionHarnessIdentity,
} from "@workspace/agent-runtime";
import { agentBrowserSkill } from "@workspace/dhis2-agent-core";

const TRIAGE_HARNESS_OPTIONS = {
  additionalSkills: { codex: [agentBrowserSkill] },
  environmentVariables: {
    model: "TRIAGE_HARNESS_MODEL",
    reasoningEffort: "TRIAGE_HARNESS_REASONING_EFFORT",
  },
} as const;

export const resolveExecutionHarnessConfig = <
  Provider extends ExecutionHarnessProvider,
>(
  provider: Provider,
  environment: Environment = process.env
): ExecutionHarnessConfigByProvider[Provider] =>
  resolveSharedExecutionHarnessConfig(
    provider,
    environment,
    TRIAGE_HARNESS_OPTIONS
  );

export const createExecutionHarnessAdapter = <
  Provider extends ExecutionHarnessProvider,
>(
  config: ExecutionHarnessConfigByProvider[Provider] & { provider: Provider }
): ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]> =>
  createSharedExecutionHarnessAdapter<Provider>(config, TRIAGE_HARNESS_OPTIONS);

export const createExecutionHarness = <
  Provider extends ExecutionHarnessProvider,
>(
  provider: Provider,
  environment: Environment = process.env
): ExecutionHarnessAdapter<ExecutionHarnessByProvider[Provider]> =>
  createSharedExecutionHarness(provider, environment, TRIAGE_HARNESS_OPTIONS);

export const resolveExecutionHarnessIdentity = (
  provider: ExecutionHarnessProvider,
  environment: Environment = process.env
): ExecutionHarnessIdentity =>
  resolveSharedExecutionHarnessIdentity(
    provider,
    environment,
    TRIAGE_HARNESS_OPTIONS
  );
