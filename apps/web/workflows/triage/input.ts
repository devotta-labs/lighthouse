import type { TriageAttachment } from "@workspace/triage-agent"

export type TriageWorkflowInput = {
  jiraKey: string
  prompt: string
  convexRunId: string
  sessionId: string
  attachments: TriageAttachment[]
}
