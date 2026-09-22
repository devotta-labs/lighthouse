import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import {
  createExecutionHarness,
  createTriageAgent,
  createTriageTools,
  createVerifierAgent,
  createVerifierTools,
  ExecutionHarnessConfigurationError,
  getTriageSandbox,
} from "@workspace/triage-agent";
import { FatalError, getWritable } from "workflow";
import { codexCredentialPool } from "@/lib/convex";
import { observeHarnessAttempt } from "@/lib/telemetry/harness";

import { triageRunSink, verifierRunSink } from "@/lib/triage/convex";
import type { TriageStage } from "@/workflows/triage/control-plane-step";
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
  stage,
}: {
  state: HarnessWorkflowState;
  input: TriageWorkflowInput;
  stage: TriageStage;
}): Promise<HarnessWorkflowState> {
  "use step";

  return await observeHarnessAttempt(
    {
      target: input.convexRunId,
      workflowToken: input.workflowToken,
      stage,
      provider: input.harness,
    },
    async (log) => {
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
      const runId = input.convexRunId;
      const credentialPool =
        executionHarness.provider === "codex"
          ? codexCredentialPool()
          : undefined;
      const credential = credentialPool
        ? await credentialPool.acquire(runId)
        : undefined;

      if (executionHarness.provider === "codex" && !credential) {
        throw new FatalError("The reserved Codex credential is unavailable.");
      }

      const onLog = (event: {
        level: string;
        message: string;
        subsystem: string;
      }) => {
        log(event);
        recentDiagnostics.push(
          `${event.level} ${event.subsystem}: ${event.message}`.slice(
            0,
            DIAGNOSTIC_MESSAGE_LIMIT
          )
        );
        if (recentDiagnostics.length > RECENT_DIAGNOSTIC_LIMIT) {
          recentDiagnostics.shift();
        }
      };
      const codexAuth =
        credential && credentialPool
          ? {
              authJson: credential.authJson,
              checkpoint: (authJson: string) =>
                stage === "verifier"
                  ? credentialPool.save(runId, credential, authJson)
                  : credentialPool.saveAndRelease(runId, credential, authJson),
            }
          : undefined;
      const agent =
        stage === "verifier"
          ? createVerifierAgent({
              executionHarness,
              ...(codexAuth ? { codexAuth } : {}),
              onLog,
              tools: createVerifierTools(
                verifierRunSink(input.convexRunId, input.workflowToken)
              ),
            })
          : createTriageAgent({
              attachments: input.attachments,
              executionHarness,
              ...(codexAuth ? { codexAuth } : {}),
              ...(input.sandboxName
                ? { sandbox: await getTriageSandbox(input.sandboxName) }
                : {}),
              onLog,
              tools: createTriageTools(
                triageRunSink(input.convexRunId, input.workflowToken)
              ),
            });
      try {
        const nextState = await runHarnessTimeSlice({
          agent,
          destroyOnFinish: true,
          writable: getWritable({ namespace: stage }),
          state,
        });
        if (
          nextState.status === "finished" &&
          nextState.finalResult?.usage?.outputTokens === 0
        ) {
          throw zeroOutputError(input.jiraKey, recentDiagnostics);
        }
        return nextState;
      } catch (error) {
        if (credential && credentialPool) {
          await credentialPool
            .release(runId, credential)
            .catch((cleanupError: unknown) => {
              log({
                level: "error",
                subsystem: "credential_cleanup",
                message:
                  cleanupError instanceof Error
                    ? cleanupError.message
                    : String(cleanupError),
              });
            });
        }
        throw error;
      }
    }
  );
}
