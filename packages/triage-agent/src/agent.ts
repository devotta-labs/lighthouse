import {
  HarnessAgent,
  type HarnessAgentAdapter,
  type HarnessDiagnostic,
} from "@ai-sdk/harness/agent"
import { createVercelSandbox } from "@ai-sdk/sandbox-vercel"
import type { InferUITools, ToolSet, UIDataTypes, UIMessage } from "ai"

import type { TriageAttachment } from "./attachments.ts"
import { withCodexAuthCheckpoint } from "./codex-auth.ts"
import { createDhis2SandboxConfig } from "./dhis2-sandbox.ts"
import {
  createExecutionHarnessAdapter,
  type ClaudeCodeHarness,
  type CodexHarness,
  type ExecutionHarnessAdapter,
  type ExecutionHarnessReasoningEffort,
} from "./execution-harness.ts"
import { TRIAGE_INSTRUCTIONS } from "./prompt.ts"
import { TRIAGE_SKILLS } from "./skills/index.ts"
import type { createTriageTools } from "./tools.ts"

const SANDBOX_VCPUS = 8
const SANDBOX_TIMEOUT_MS = 4 * 60 * 60 * 1_000

type SharedTriageAgentOptions<TOOLS extends ToolSet> = {
  tools?: TOOLS
  additionalInstructions?: string
  attachments?: readonly TriageAttachment[]
  onLog?: (event: HarnessDiagnostic) => void
  codexAuth?: {
    authJson: string
    checkpoint: (authJson: string) => Promise<void>
  }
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
  const { tools, additionalInstructions, attachments, onLog, codexAuth } =
    options
  const executionHarness =
    options.executionHarness ??
    createExecutionHarnessAdapter({
      provider: "claude-code",
      oauthToken: options.oauthToken,
      reasoningEffort: options.effortLevel ?? "medium",
    })

  const sandbox = createVercelSandbox({
    ports: [4000, 8080],
    runtime: "node24",
    resources: { vcpus: SANDBOX_VCPUS },
    timeout: SANDBOX_TIMEOUT_MS,
    env: { ...executionHarness.sandboxEnvironment },
  })

  return new HarnessAgent({
    id: "dhis2-triage",
    harness: executionHarness.harness,
    sandbox: codexAuth
      ? withCodexAuthCheckpoint(sandbox, codexAuth.checkpoint)
      : sandbox,
    sandboxConfig: createDhis2SandboxConfig({
      attachments,
      codexAuthJson: codexAuth?.authJson,
    }),
    tools,
    skills: [...TRIAGE_SKILLS, ...(executionHarness.additionalSkills ?? [])],
    instructions: additionalInstructions
      ? `${TRIAGE_INSTRUCTIONS}\n\n${additionalInstructions}`
      : TRIAGE_INSTRUCTIONS,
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
