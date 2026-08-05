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

const RECENT_DIAGNOSTIC_LIMIT = 8;
const DIAGNOSTIC_MESSAGE_LIMIT = 300;

function zeroOutputError(jiraKey: string, diagnostics: string[]): FatalError {
  const evidence =
    diagnostics.length > 0
      ? `Recent harness diagnostics:\n${diagnostics.join("\n")}`
      : "The harness emitted no diagnostics.";
  return new FatalError(
    `Harness session for ${jiraKey} ended without producing any output. ${evidence}`
  );
}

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

  const recentDiagnostics: string[] = [];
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
      recentDiagnostics.push(
        `${event.level} ${event.subsystem}: ${event.message}`.slice(
          0,
          DIAGNOSTIC_MESSAGE_LIMIT
        )
      );
      if (recentDiagnostics.length > RECENT_DIAGNOSTIC_LIMIT) {
        recentDiagnostics.shift();
      }
    },
  });
  try {
    const nextState = await runHarnessTimeSlice({
      agent,
      destroyOnFinish: true,
      onNativeUsage: () => {
        console.error(
          `[triage ${input.jiraKey}] Workflow Harness now reports usage itself; remove the usage compatibility shim.`
        );
      },
      state,
    });
    if (
      nextState.status === "finished" &&
      (nextState.finalResult?.usage?.outputTokens ?? 0) === 0
    ) {
      throw zeroOutputError(input.jiraKey, recentDiagnostics);
    }
    return nextState;
  } catch (error) {
    if (credential && credentialPool) {
      await credentialPool.release(runId, credential);
    }
    throw error;
  }
}
