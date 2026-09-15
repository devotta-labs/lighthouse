import {
  HarnessAgent,
  type HarnessAgentAdapter,
  type HarnessDiagnostic,
} from "@ai-sdk/harness/agent";
import type { Sandbox } from "@vercel/sandbox";
import type { Dhis2Attachment } from "@workspace/dhis2-agent-core";
import type { InferUITools, ToolSet, UIDataTypes, UIMessage } from "ai";

import {
  type ClaudeCodeHarness,
  type CodexHarness,
  createExecutionHarnessAdapter,
  type ExecutionHarnessAdapter,
  type ExecutionHarnessReasoningEffort,
  withCodexAuthCheckpoint,
} from "../harness/index.ts";
import { createDhis2SandboxConfig } from "../sandbox/dhis2-sandbox.ts";
import { createTriageSandboxProvider } from "../sandbox/provider.ts";
import { TRIAGE_SKILLS } from "../skills/index.ts";
import { TRIAGE_INSTRUCTIONS } from "./prompt.ts";
import type { createTriageTools } from "./tools.ts";

interface SharedTriageAgentOptions<TOOLS extends ToolSet> {
  additionalInstructions?: string;
  attachments?: readonly Dhis2Attachment[];
  codexAuth?: {
    authJson: string;
    checkpoint: (authJson: string) => Promise<void>;
  };
  onLog?: (event: HarnessDiagnostic) => void;
  sandbox?: Sandbox;
  tools?: TOOLS;
}

type TriageAgentHarnessOptions =
  | {
      executionHarness: ExecutionHarnessAdapter;
      oauthToken?: never;
      effortLevel?: never;
    }
  | {
      executionHarness?: never;
      oauthToken: string;
      effortLevel?: ExecutionHarnessReasoningEffort;
    };

export function createTriageAgent<TOOLS extends ToolSet = ToolSet>(
  options: SharedTriageAgentOptions<TOOLS> & TriageAgentHarnessOptions
) {
  const {
    tools,
    additionalInstructions,
    attachments,
    onLog,
    codexAuth,
    sandbox,
  } = options;
  const executionHarness =
    options.executionHarness ??
    createExecutionHarnessAdapter({
      oauthToken: options.oauthToken,
      provider: "claude-code",
      reasoningEffort: options.effortLevel ?? "medium",
    });

  const sandboxProvider = createTriageSandboxProvider({
    env: { ...executionHarness.sandboxEnvironment },
    sandbox,
  });

  return new HarnessAgent({
    harness: executionHarness.harness,
    id: "dhis2-triage",
    instructions: additionalInstructions
      ? `${TRIAGE_INSTRUCTIONS}\n\n${additionalInstructions}`
      : TRIAGE_INSTRUCTIONS,
    model: executionHarness.model,
    permissionMode: "allow-all",
    sandbox: codexAuth
      ? withCodexAuthCheckpoint(sandboxProvider, codexAuth.checkpoint, {
          preserveSandbox: sandbox !== null && sandbox !== undefined,
        })
      : sandboxProvider,
    sandboxConfig: createDhis2SandboxConfig({
      attachments,
      codexAuthJson: codexAuth?.authJson,
    }),
    skills: [...TRIAGE_SKILLS, ...(executionHarness.additionalSkills ?? [])],
    tools,
    ...(onLog ? { debug: { enabled: true, level: "warn" }, onLog } : {}),
  });
}

type SupportedHarnessBuiltinTools = Omit<
  CodexHarness["builtinTools"],
  keyof ClaudeCodeHarness["builtinTools"]
> &
  ClaudeCodeHarness["builtinTools"];

export type TriageAgent = HarnessAgent<
  HarnessAgentAdapter<SupportedHarnessBuiltinTools>,
  ReturnType<typeof createTriageTools>
>;

export type TriageUITools = InferUITools<TriageAgent["tools"]>;

export type TriageUIMessage = UIMessage<unknown, UIDataTypes, TriageUITools>;
