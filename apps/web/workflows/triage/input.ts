import type {
  ExecutionHarnessProvider,
  TriageAttachment,
} from "@workspace/triage-agent";

export interface TriageWorkflowInput {
  attachments: TriageAttachment[];
  convexRunId: string;
  harness: ExecutionHarnessProvider;
  jiraKey: string;
  prompt: string;
  sandboxName?: string;
  sessionId: string;
  skipVerifier: boolean;
  verifierPrompt: string;
  verifierSessionId: string;
  workflowToken: string;
}
