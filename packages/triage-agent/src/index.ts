export {
  VercelAuthError,
  assertVercelAuth,
  getVercelAuth,
  vercelAuthSchema,
  type VercelAuth,
} from "@workspace/agent-runtime";

export type { Dhis2Attachment as TriageAttachment } from "@workspace/dhis2-agent-core";

export {
  createTriageTools,
  harnessFeedbackSchema,
  triageResultSchema,
  type HarnessFeedback,
  type TriageResult,
  type TriageRunSink,
} from "./agent/tools.ts";

export {
  createTriageAgent,
  type TriageAgent,
  type TriageUIMessage,
  type TriageUITools,
} from "./agent/triage-agent.ts";

export {
  EXECUTION_HARNESS_PROVIDERS,
  ExecutionHarnessConfigurationError,
  createCodexCredentialPool,
  createExecutionHarness,
  createExecutionHarnessAdapter,
  resolveExecutionHarnessConfig,
  resolveExecutionHarnessIdentity,
  type CodexCredentialLease,
  type CodexCredentialPool,
  type ExecutionHarnessAdapter,
  type ExecutionHarnessConfig,
  type ExecutionHarnessIdentity,
  type ExecutionHarnessProvider,
} from "./harness/index.ts";

export {
  buildTriagePrompt,
  buildVerifierPrompt,
  fetchIssue,
  issueAttachments,
  ticketFields,
  ticketSnapshot,
} from "./jira/client.ts";

export {
  createRun,
  createTriageRunSink,
  createVerifierRunSink,
  type CreateRunCaller,
  type TicketSnapshot,
  type TriageRunSinkCaller,
  type VerifierRunSinkCaller,
} from "./runs/run-sink.ts";

export { triageSessionId, verifierSessionId } from "./runs/session-id.ts";

export {
  DEFAULT_APP_URL,
  fetchTriageRunRecord,
  fetchWorkflowRunResult,
  resolveAppUrl,
  startWorkflowRun,
  tailWorkflowRun,
  triageRunUrl,
  type StartedWorkflowRun,
  type TailWorkflowRunOptions,
  type TriageRunRecord,
  type TriageUIMessageChunk,
  type WorkflowRunResult,
} from "./runs/workflow-client.ts";

export { createDhis2SandboxConfig } from "./sandbox/dhis2-sandbox.ts";

export {
  TRIAGE_SANDBOX_PORTS,
  TRIAGE_SANDBOX_TIMEOUT_MS,
  TRIAGE_SANDBOX_VCPUS,
  bootstrapTriageSandbox,
  createTriageSandboxProvider,
  destroyTriageSandbox,
  getTriageSandbox,
  stopExternalTriageSandbox,
} from "./sandbox/provider.ts";

export {
  createVerifierTools,
  verifierVerdictSchema,
  type VerifierRunSink,
  type VerifierVerdict,
} from "./verifier/tools.ts";

export {
  createVerifierAgent,
  type VerifierAgent,
  type VerifierUIMessage,
  type VerifierUITools,
} from "./verifier/verifier-agent.ts";
