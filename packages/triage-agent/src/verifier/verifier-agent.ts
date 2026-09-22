import type {
  HarnessAgentAdapter,
  HarnessDiagnostic,
} from "@ai-sdk/harness/agent";
import { HarnessAgent } from "@ai-sdk/harness/agent";
import type { Sandbox } from "@vercel/sandbox";
import type { ExecutionHarnessAdapter } from "@workspace/agent-runtime";
import {
  createAgentSandboxProvider,
  withCodexAuthCheckpoint,
} from "@workspace/agent-runtime";
import { createCodexAuthSandboxConfig } from "@workspace/dhis2-agent-core";
import type { InferUITools, ToolSet, UIDataTypes, UIMessage } from "ai";

import type { ClaudeCodeHarness, CodexHarness } from "../harness/index.ts";
import { VERIFIER_SKILLS } from "../skills/index.ts";
import { VERIFIER_INSTRUCTIONS } from "./prompt.ts";
import type { createVerifierTools } from "./tools.ts";

interface VerifierAgentOptions<TOOLS extends ToolSet> {
  additionalInstructions?: string;
  codexAuth?: {
    authJson: string;
    checkpoint: (authJson: string) => Promise<void>;
  };
  executionHarness: ExecutionHarnessAdapter;
  onLog?: (event: HarnessDiagnostic) => void;
  sandbox?: Sandbox;
  tools?: TOOLS;
}

const VERIFIER_SANDBOX_PORTS = [4000] as const;

export const createVerifierAgent = <TOOLS extends ToolSet = ToolSet>(
  options: VerifierAgentOptions<TOOLS>
) => {
  const { executionHarness, codexAuth, onLog, sandbox, tools } = options;

  const sandboxProvider = createAgentSandboxProvider({
    bridgePorts: VERIFIER_SANDBOX_PORTS,
    env: executionHarness.sandboxEnvironment,
    resources: { vcpus: 2 },
    runtime: "node24",
    sandbox,
  });

  return new HarnessAgent({
    harness: executionHarness.harness,
    id: "dhis2-verifier",
    instructions: options.additionalInstructions
      ? `${VERIFIER_INSTRUCTIONS}\n\n${options.additionalInstructions}`
      : VERIFIER_INSTRUCTIONS,
    model: executionHarness.model,
    permissionMode: "allow-all",
    sandbox: codexAuth
      ? withCodexAuthCheckpoint(sandboxProvider, codexAuth.checkpoint)
      : sandboxProvider,
    sandboxConfig: createCodexAuthSandboxConfig(codexAuth?.authJson),
    skills: [...VERIFIER_SKILLS, ...(executionHarness.additionalSkills ?? [])],
    tools,
    debug: onLog ? { enabled: true, level: "warn" } : undefined,
    onLog,
  });
};

type SupportedHarnessBuiltinTools = Omit<
  CodexHarness["builtinTools"],
  keyof ClaudeCodeHarness["builtinTools"]
> &
  ClaudeCodeHarness["builtinTools"];

export type VerifierAgent = HarnessAgent<
  HarnessAgentAdapter<SupportedHarnessBuiltinTools>,
  ReturnType<typeof createVerifierTools>
>;

export type VerifierUITools = InferUITools<VerifierAgent["tools"]>;

export type VerifierUIMessage = UIMessage<
  unknown,
  UIDataTypes,
  VerifierUITools
>;
