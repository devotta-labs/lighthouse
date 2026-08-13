import { HarnessAgent, type HarnessDiagnostic } from "@ai-sdk/harness/agent";
import type { Sandbox } from "@vercel/sandbox";
import {
  type ClaudeCodeHarness,
  createAgentSandboxProvider,
  createClaudeCodeHarnessAdapter,
  type ExecutionHarnessAdapter,
  type ExecutionHarnessReasoningEffort,
} from "@workspace/agent-runtime";

import { VALIDATION_AGENT_INSTRUCTIONS } from "./prompt.ts";

export const VALIDATION_SANDBOX_PORTS = [4000, 8080] as const;

interface SharedValidationAgentOptions {
  onLog?: (event: HarnessDiagnostic) => void;
  sandbox?: Sandbox;
}

type ValidationAgentHarnessOptions =
  | {
      executionHarness: ExecutionHarnessAdapter<ClaudeCodeHarness>;
      oauthToken?: never;
      effortLevel?: never;
    }
  | {
      executionHarness?: never;
      oauthToken: string;
      effortLevel?: ExecutionHarnessReasoningEffort;
    };

export function createValidationAgent(
  options: SharedValidationAgentOptions & ValidationAgentHarnessOptions
) {
  const { onLog, sandbox } = options;
  const executionHarness =
    options.executionHarness ??
    createClaudeCodeHarnessAdapter({
      oauthToken: options.oauthToken,
      provider: "claude-code",
      reasoningEffort: options.effortLevel ?? "medium",
    });
  const sandboxProvider = createAgentSandboxProvider({
    bridgePorts: VALIDATION_SANDBOX_PORTS,
    env: executionHarness.sandboxEnvironment,
    runtime: "node24",
    sandbox,
  });

  return new HarnessAgent({
    harness: executionHarness.harness,
    id: "validation-agent",
    instructions: VALIDATION_AGENT_INSTRUCTIONS,
    permissionMode: "allow-all",
    sandbox: sandboxProvider,
    skills: [],
    ...(onLog ? { debug: { enabled: true, level: "warn" }, onLog } : {}),
  });
}

export type ValidationAgent = ReturnType<typeof createValidationAgent>;
