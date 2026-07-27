import {
  runHarnessAgentSlice,
  type HarnessWorkflowState,
} from "@ai-sdk/workflow-harness"
import { createTriageAgent, createTriageTools } from "@workspace/triage-agent"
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

  const oauthToken = process.env.CLAUDE_CODE_OAUTH_TOKEN
  if (!oauthToken) {
    throw new FatalError(
      "CLAUDE_CODE_OAUTH_TOKEN is not configured on the server."
    )
  }

  const agent = createTriageAgent({
    oauthToken,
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
