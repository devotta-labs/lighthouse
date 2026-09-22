import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import {
  createHarnessWorkflowState,
  finalizeHarnessWorkflow,
} from "@ai-sdk/workflow-harness";
import { sleep } from "workflow";

import { attachTriageWorkflow } from "@/workflows/triage/attach-run-step";
import type { TriageStage } from "@/workflows/triage/control-plane-step";
import {
  completeTriageStage,
  finalizeGatedRun,
  finalizeTriageRun,
  releaseExecutionCredential,
  requireTriageResult,
  requireVerifierVerdict,
  startTriageStage,
} from "@/workflows/triage/control-plane-step";
import { failTriageRun } from "@/workflows/triage/fail-run-step";
import type { TriageWorkflowInput } from "@/workflows/triage/input";
import { reserveExecutionCredential } from "@/workflows/triage/reserve-credential-step";
import { runTriageSlice } from "@/workflows/triage/run-slice-step";
/* eslint-disable no-await-in-loop -- Stream reads, polling, and state transitions must complete in order before the next iteration. */

const runStage = async (
  input: TriageWorkflowInput,
  stage: TriageStage,
  initialState: HarnessWorkflowState
): Promise<HarnessWorkflowState> => {
  let state = initialState;

  do {
    state = await runTriageSlice({ input, stage, state });
  } while (state.status === "ready_for_next_step");

  if (state.status !== "finished") {
    throw new Error(
      state.error ?? `${stage} for ${input.jiraKey} ended with ${state.status}.`
    );
  }

  return state;
};

export const triageWorkflow = async (input: TriageWorkflowInput) => {
  "use workflow";

  let currentStage: TriageStage = input.skipVerifier ? "triage" : "verifier";
  let verifierState: HarnessWorkflowState | null = null;

  try {
    await attachTriageWorkflow(input.convexRunId, input.workflowToken);

    while (
      !(await reserveExecutionCredential(
        input.convexRunId,
        input.harness,
        input.workflowToken
      ))
    ) {
      await sleep("10s");
    }

    if (!input.skipVerifier) {
      await startTriageStage(
        input.convexRunId,
        input.workflowToken,
        "verifier"
      );
      verifierState = await runStage(
        input,
        "verifier",
        createHarnessWorkflowState({
          prompt: input.verifierPrompt,
          sessionId: input.verifierSessionId,
        })
      );

      const gate = await requireVerifierVerdict(
        input.convexRunId,
        input.workflowToken,
        input.jiraKey
      );

      await completeTriageStage(
        input.convexRunId,
        input.workflowToken,
        "verifier"
      );

      if (gate === "failed") {
        await finalizeGatedRun(input.convexRunId, input.workflowToken);
        await releaseExecutionCredential(input.convexRunId, input.harness);

        return finalizeHarnessWorkflow(verifierState);
      }
    }

    currentStage = "triage";
    await startTriageStage(input.convexRunId, input.workflowToken, "triage");

    const triageState = await runStage(
      input,
      "triage",
      createHarnessWorkflowState({
        prompt: input.prompt,
        sessionId: input.sessionId,
      })
    );

    await requireTriageResult(
      input.convexRunId,
      input.workflowToken,
      input.jiraKey
    );
    await completeTriageStage(input.convexRunId, input.workflowToken, "triage");
    await finalizeTriageRun(input.convexRunId, input.workflowToken);

    return finalizeHarnessWorkflow(triageState);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await failTriageRun({
      convexRunId: input.convexRunId,
      error: message,
      stage: currentStage,
      workflowToken: input.workflowToken,
    });

    try {
      await releaseExecutionCredential(input.convexRunId, input.harness);
    } catch {
      // Cleanup is best effort; the caller handles the primary failure.
    }

    throw error;
  }
};
