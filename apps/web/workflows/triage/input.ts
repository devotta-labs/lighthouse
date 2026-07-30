import type {
  ExecutionHarnessProvider,
  TriageAttachment,
} from "@workspace/triage-agent"

export type TriageWorkflowInput = {
  jiraKey: string
  harness: ExecutionHarnessProvider
  prompt: string
  convexRunId: string
  sessionId: string
  attachments: TriageAttachment[]
  sandboxName?: string
}
