import { HarnessAgent, type HarnessDiagnostic } from "@ai-sdk/harness/agent"
import { createClaudeCode } from "@ai-sdk/harness-claude-code"
import { createVercelSandbox } from "@ai-sdk/sandbox-vercel"
import type { InferUITools, ToolSet, UIDataTypes, UIMessage } from "ai"

import type { TriageAttachment } from "./attachments.ts"
import { createDhis2SandboxConfig } from "./dhis2-sandbox.ts"
import { TRIAGE_INSTRUCTIONS } from "./prompt.ts"
import { TRIAGE_SKILLS } from "./skills/index.ts"
import type { createTriageTools } from "./tools.ts"

const SANDBOX_VCPUS = 8
const SANDBOX_TIMEOUT_MS = 4 * 60 * 60 * 1_000

export function createTriageAgent<TOOLS extends ToolSet = ToolSet>({
  oauthToken,
  tools,
  effortLevel = "medium",
  additionalInstructions,
  attachments,
  onLog,
}: {
  oauthToken: string
  tools?: TOOLS
  effortLevel?: "low" | "medium" | "high"
  additionalInstructions?: string
  attachments?: readonly TriageAttachment[]
  onLog?: (event: HarnessDiagnostic) => void
}) {
  return new HarnessAgent({
    id: "dhis2-triage",
    harness: createClaudeCode({
      model: "claude-opus-5",
      auth: { anthropic: {} },
    }),
    sandbox: createVercelSandbox({
      ports: [4000, 8080],
      runtime: "node24",
      resources: { vcpus: SANDBOX_VCPUS },
      timeout: SANDBOX_TIMEOUT_MS,
      env: {
        CLAUDE_CODE_OAUTH_TOKEN: oauthToken,
        CLAUDE_CODE_EFFORT_LEVEL: effortLevel,
      },
    }),
    sandboxConfig: createDhis2SandboxConfig({ attachments }),
    tools,
    skills: TRIAGE_SKILLS,
    instructions: additionalInstructions
      ? `${TRIAGE_INSTRUCTIONS}\n\n${additionalInstructions}`
      : TRIAGE_INSTRUCTIONS,
    permissionMode: "allow-all",
    ...(onLog ? { onLog, debug: { enabled: true, level: "warn" } } : {}),
  })
}

export type TriageAgent = ReturnType<
  typeof createTriageAgent<ReturnType<typeof createTriageTools>>
>

export type TriageUITools = InferUITools<TriageAgent["tools"]>

export type TriageUIMessage = UIMessage<unknown, UIDataTypes, TriageUITools>
