import {
  runHarnessAgentSlice,
  type HarnessWorkflowState,
} from "@ai-sdk/workflow-harness"
import {
  createExecutionHarness,
  createTriageAgent,
  createTriageTools,
  ExecutionHarnessConfigurationError,
  getTriageSandbox,
} from "@workspace/triage-agent"
import { FatalError } from "workflow"

import {
  triageCodexCredentialPool,
  triageRunId,
  triageRunSink,
} from "@/lib/triage/convex"
import type { TriageWorkflowInput } from "@/workflows/triage/input"

type HarnessStreamResult = {
  totalUsage: PromiseLike<unknown>
}

function captureHarnessStreamResult<Agent extends object>(
  agent: Agent,
  capture: (result: HarnessStreamResult) => void
): Agent {
  return new Proxy(agent, {
    get(target, property) {
      const value = Reflect.get(target, property, target)
      if (typeof value !== "function") return value

      if (property === "stream" || property === "continueStream") {
        return async (...args: unknown[]) => {
          const result = await Reflect.apply(value, target, args)
          if (
            result != null &&
            typeof result === "object" &&
            "totalUsage" in result
          ) {
            capture(result as HarnessStreamResult)
          }
          return result
        }
      }

      return value.bind(target)
    },
  })
}

async function applyWorkflowUsageCompatibility(
  jiraKey: string,
  state: HarnessWorkflowState,
  result: HarnessStreamResult,
  transformUsage: (usage: unknown) =>
    | {
        readonly inputTokens?: number
        readonly outputTokens?: number
      }
    | undefined
): Promise<HarnessWorkflowState> {
  if (state.status !== "finished" || state.finalResult == null) return state

  const rawUsage = await Promise.resolve(result.totalUsage).catch(
    () => undefined
  )
  const usage = transformUsage(rawUsage)
  if (usage == null) return state

  // @ai-sdk/workflow-harness@1.0.43 reads an obsolete nested usage shape.
  // Keep the workaround loud so a dependency update tells us to remove it.
  if (state.finalResult.usage != null) {
    console.error(
      `[triage ${jiraKey}] Workflow Harness now reports usage itself; remove the usage compatibility shim.`
    )
    return state
  }

  return {
    ...state,
    finalResult: {
      ...state.finalResult,
      usage,
    },
  }
}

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
    executionHarness = createExecutionHarness(input.harness)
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
    tools: createTriageTools(
      triageRunSink(input.convexRunId, input.workflowToken)
    ),
    attachments: input.attachments,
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
      )
    },
  })
  let harnessResult: HarnessStreamResult | undefined
  const workflowAgent = captureHarnessStreamResult(agent, (result) => {
    harnessResult = result
  })

  try {
    const nextState = await runHarnessAgentSlice({
      agent: workflowAgent,
      state,
      destroyOnFinish: true,
    })
    const transformUsage = executionHarness.workflowUsageTransformer
    return harnessResult && transformUsage
      ? await applyWorkflowUsageCompatibility(
          input.jiraKey,
          nextState,
          harnessResult,
          transformUsage
        )
      : nextState
  } catch (error) {
    if (credential && credentialPool) {
      await credentialPool.release(runId, credential)
    }
    throw error
  }
}
