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

import {
  triageCodexCredentialPool,
  triageRunId,
  triageRunSink,
} from "@/lib/triage/convex"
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

  const runId = triageRunId(input.convexRunId)
  const credentialPool =
    executionHarness.provider === "codex"
      ? triageCodexCredentialPool()
      : undefined
  const credential = credentialPool
    ? await credentialPool.acquire(runId)
    : undefined

  if (executionHarness.provider === "codex" && !credential) {
    throw new FatalError("The reserved Codex credential is unavailable.")
  }

  const agent = createTriageAgent({
    executionHarness,
    tools: createTriageTools(triageRunSink(input.convexRunId)),
    attachments: input.attachments,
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
      )
    },
  })

  try {
    return await runHarnessAgentSlice({
      agent,
      state,
      destroyOnFinish: true,
    })
  } catch (error) {
    if (credential && credentialPool) {
      await credentialPool.release(runId, credential)
    }
    throw error
  }
}
