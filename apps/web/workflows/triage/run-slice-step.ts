import {
  runHarnessAgentSlice,
  type HarnessWorkflowState,
} from "@ai-sdk/workflow-harness"
import { FatalError } from "workflow"

import type { TriageWorkflowInput } from "@/workflows/triage/input"

export async function runTriageSlice({
  state,
  input,
}: {
  state: HarnessWorkflowState
  input: TriageWorkflowInput
}): Promise<HarnessWorkflowState> {
  "use step"

  const oauthToken = process.env.CLAUDE_CODE_OAUTH_TOKEN
  if (!oauthToken) {
    throw new FatalError(
      "CLAUDE_CODE_OAUTH_TOKEN is not configured on the server."
    )
  }

  const [{ createTriageAgent, createTriageTools }, { triageRunSink }] =
    await Promise.all([
      import("@workspace/triage-agent"),
      import("@/lib/triage/convex"),
    ])

  const agent = createTriageAgent({
    oauthToken,
    tools: createTriageTools(triageRunSink(input.convexRunId)),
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
