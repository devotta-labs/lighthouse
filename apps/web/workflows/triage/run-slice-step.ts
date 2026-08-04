import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import {
  createExecutionHarness,
  createTriageAgent,
  createTriageTools,
  ExecutionHarnessConfigurationError,
  getTriageSandbox,
} from "@workspace/triage-agent";
import { FatalError } from "workflow";

import {
  triageCodexCredentialPool,
  triageRunId,
  triageRunSink,
} from "@/lib/triage/convex";
import type { TriageWorkflowInput } from "@/workflows/triage/input";
import { runHarnessTimeSlice } from "@/workflows/triage/run-harness-time-slice";

export async function runTriageSlice({
  state,
  input,
}: {
  state: HarnessWorkflowState;
  input: TriageWorkflowInput;
}): Promise<HarnessWorkflowState> {
  "use step";

  let executionHarness: ReturnType<typeof createExecutionHarness>;
  try {
    executionHarness = createExecutionHarness(input.harness);
  } catch (error) {
    if (error instanceof ExecutionHarnessConfigurationError) {
      const fatalError = new FatalError(error.message);
      fatalError.cause = error;
      throw fatalError;
    }
    throw error;
  }

  const runId = triageRunId(input.convexRunId);
  const credentialPool =
    executionHarness.provider === "codex"
      ? triageCodexCredentialPool()
      : undefined;
  const credential = credentialPool
    ? await credentialPool.acquire(runId)
    : undefined;

  if (executionHarness.provider === "codex" && !credential) {
    throw new FatalError("The reserved Codex credential is unavailable.");
  }

  const agent = createTriageAgent({
    attachments: input.attachments,
    executionHarness,
    tools: createTriageTools(
      triageRunSink(input.convexRunId, input.workflowToken)
    ),
    ...(input.sandboxName
      ? { sandbox: await getTriageSandbox(input.sandboxName) }
      : {}),
    ...(credential && credentialPool
      ? {
          codexAuth: {
            authJson: credential.authJson,
            checkpoint: (authJson: string) =>
              credentialPool.saveAndRelease(runId, credential, authJson),
          },
        }
      : {}),
    onLog: (event) => {
      console.error(
        `[triage ${input.jiraKey}] ${event.level} ${event.subsystem}: ${event.message}`
      );
    },
  });
  try {
    return await runHarnessTimeSlice({
      agent,
      destroyOnFinish: true,
      onNativeUsage: () => {
        console.error(
          `[triage ${input.jiraKey}] Workflow Harness now reports usage itself; remove the usage compatibility shim.`
        );
      },
      state,
    });
  } catch (error) {
    if (credential && credentialPool) {
      await credentialPool.release(runId, credential);
    }
    throw error;
  }
}
