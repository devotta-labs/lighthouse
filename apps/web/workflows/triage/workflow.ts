import {
  createHarnessWorkflowState,
  finalizeHarnessWorkflow,
} from "@ai-sdk/workflow-harness";
import { sleep } from "workflow";

import { attachTriageWorkflow } from "@/workflows/triage/attach-run-step";
import {
  ensureTriageRunReported,
  failTriageRun,
} from "@/workflows/triage/fail-run-step";
import type { TriageWorkflowInput } from "@/workflows/triage/input";
import { reserveExecutionCredential } from "@/workflows/triage/reserve-credential-step";
import { runTriageSlice } from "@/workflows/triage/run-slice-step";

export async function triageWorkflow(input: TriageWorkflowInput) {
  "use workflow";

  let state = createHarnessWorkflowState({
    prompt: input.prompt,
    sessionId: input.sessionId,
  });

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

    do {
      state = await runTriageSlice({ input, state });
    } while (state.status === "ready_for_next_step");
  } catch (error) {
    await failTriageRun({
      convexRunId: input.convexRunId,
      error: error instanceof Error ? error.message : String(error),
      workflowToken: input.workflowToken,
    });
    throw error;
  }

  if (state.status === "finished") {
    await ensureTriageRunReported({
      convexRunId: input.convexRunId,
      jiraKey: input.jiraKey,
      workflowToken: input.workflowToken,
    });
  } else {
    await failTriageRun({
      convexRunId: input.convexRunId,
      error:
        state.error ??
        `Triage run for ${input.jiraKey} ended with status ${state.status}.`,
      workflowToken: input.workflowToken,
    });
  }

  return finalizeHarnessWorkflow(state);
}
