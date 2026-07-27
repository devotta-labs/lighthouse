import {
  createHarnessWorkflowState,
  finalizeHarnessWorkflow,
} from "@ai-sdk/workflow-harness"

import { failTriageRun } from "@/workflows/triage/fail-run-step"
import type { TriageWorkflowInput } from "@/workflows/triage/input"
import { runTriageSlice } from "@/workflows/triage/run-slice-step"

export async function triageWorkflow(input: TriageWorkflowInput) {
  "use workflow"

  let state = createHarnessWorkflowState({
    prompt: input.prompt,
    sessionId: input.sessionId,
  })

  try {
    while (state.status === "running" || state.status === "timed_out") {
      state = await runTriageSlice({ state, input })
    }
  } catch (error) {
    await failTriageRun({
      convexRunId: input.convexRunId,
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }

  if (state.status !== "finished") {
    await failTriageRun({
      convexRunId: input.convexRunId,
      error:
        state.error ??
        `Triage run for ${input.jiraKey} ended with status ${state.status}.`,
    })
  }

  return finalizeHarnessWorkflow(state)
}
