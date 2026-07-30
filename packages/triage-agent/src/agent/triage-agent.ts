import {
  HarnessAgent,
  type HarnessAgentAdapter,
  type HarnessDiagnostic,
} from "@ai-sdk/harness/agent"
import type { Sandbox } from "@vercel/sandbox"
import type { InferUITools, ToolSet, UIDataTypes, UIMessage } from "ai"

import {
  createExecutionHarnessAdapter,
  withCodexAuthCheckpoint,
  type ClaudeCodeHarness,
  type CodexHarness,
  type ExecutionHarnessAdapter,
  type ExecutionHarnessReasoningEffort,
} from "../harness/index.ts"
import type { TriageAttachment } from "../sandbox/attachments.ts"
import { createDhis2SandboxConfig } from "../sandbox/dhis2-sandbox.ts"
import {
  dhis2SandboxEnvironment,
  resolveDhis2Environment,
  type Dhis2Environment,
} from "../sandbox/environment.ts"
import { createTriageSandboxProvider } from "../sandbox/provider.ts"
import { TRIAGE_SKILLS } from "../skills/index.ts"
import { triageInstructions } from "./prompt.ts"
import type { createTriageTools } from "./tools.ts"

type SharedTriageAgentOptions<TOOLS extends ToolSet> = {
  tools?: TOOLS
  additionalInstructions?: string
  attachments?: readonly TriageAttachment[]
  onLog?: (event: HarnessDiagnostic) => void
  codexAuth?: {
    authJson: string
    checkpoint: (authJson: string) => Promise<void>
  }
  sandbox?: Sandbox
  environment?: Dhis2Environment
}

type TriageAgentHarnessOptions =
  | {
      executionHarness: ExecutionHarnessAdapter
      oauthToken?: never
      effortLevel?: never
    }
  | {
      executionHarness?: never
      oauthToken: string
      effortLevel?: ExecutionHarnessReasoningEffort
    }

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
    environment = resolveDhis2Environment(),
  } = options
  const executionHarness =
    options.executionHarness ??
    createExecutionHarnessAdapter({
      provider: "claude-code",
      oauthToken: options.oauthToken,
      reasoningEffort: options.effortLevel ?? "medium",
    })

  const sandboxProvider = createTriageSandboxProvider({
    sandbox,
    env: {
      ...executionHarness.sandboxEnvironment,
      ...dhis2SandboxEnvironment(environment),
    },
  })
  const instructions = triageInstructions(environment)

  return new HarnessAgent({
    id: "dhis2-triage",
    harness: executionHarness.harness,
    sandbox: codexAuth
      ? withCodexAuthCheckpoint(sandboxProvider, codexAuth.checkpoint, {
          preserveSandbox: sandbox != null,
        })
      : sandboxProvider,
    sandboxConfig: createDhis2SandboxConfig({
      attachments,
      codexAuthJson: codexAuth?.authJson,
      environment,
    }),
    tools,
    skills: [...TRIAGE_SKILLS, ...(executionHarness.additionalSkills ?? [])],
    instructions: additionalInstructions
      ? `${instructions}\n\n${additionalInstructions}`
      : instructions,
    permissionMode: "allow-all",
    ...(onLog ? { onLog, debug: { enabled: true, level: "warn" } } : {}),
  })
}

type SupportedHarnessBuiltinTools = Omit<
  CodexHarness["builtinTools"],
  keyof ClaudeCodeHarness["builtinTools"]
> &
  ClaudeCodeHarness["builtinTools"]

export type TriageAgent = HarnessAgent<
  HarnessAgentAdapter<SupportedHarnessBuiltinTools>,
  ReturnType<typeof createTriageTools>
>

export type TriageUITools = InferUITools<TriageAgent["tools"]>

export type TriageUIMessage = UIMessage<unknown, UIDataTypes, TriageUITools>
