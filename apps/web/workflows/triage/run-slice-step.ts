import {
  runHarnessAgentSlice,
  type HarnessWorkflowState,
} from "@ai-sdk/workflow-harness"
import {
  createExecutionHarnessFromEnvironment,
  createTriageAgent,
  createTriageTools,
  ExecutionHarnessConfigurationError,
} from "@workspace/triage-agent"
import { FatalError } from "workflow"

import { triageRunSink } from "@/lib/triage/convex"
import type { TriageWorkflowInput } from "@/workflows/triage/input"

export async function runTriageSlice({
  state,
  input,
}: {
  state: HarnessWorkflowState
  input: TriageWorkflowInput
}): Promise<HarnessWorkflowState> {
  "use step"

  let executionHarness
  try {
    executionHarness = createExecutionHarnessFromEnvironment()
  } catch (error) {
    if (error instanceof ExecutionHarnessConfigurationError) {
      throw new FatalError(error.message)
    }
    throw error
  }

  const agent = createTriageAgent({
    executionHarness,
    tools: createTriageTools(triageRunSink(input.convexRunId)),
    attachments: input.attachments,
    onLog: (event) => {
      console.error(
        `[triage ${input.jiraKey}] ${event.level} ${event.subsystem}: ${event.message}`
      )
    },
  })

  return runHarnessAgentSlice({
    agent,
    state,
    destroyOnFinish: true,
  })
}
