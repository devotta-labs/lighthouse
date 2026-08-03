import {
  runHarnessAgentTimeSlice,
  type HarnessWorkflowAgent,
  type HarnessWorkflowState,
  type HarnessWorkflowStreamResult,
  type HarnessWorkflowUsageSummary,
  type RunHarnessAgentTimeSliceOptions,
} from "@ai-sdk/workflow-harness"

type UsageCompatibilityOptions = Omit<
  RunHarnessAgentTimeSliceOptions,
  "agent"
> & {
  agent: HarnessWorkflowAgent
  onNativeUsage?: () => void
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined
}

export function toWorkflowUsageSummary(
  usage: unknown
): HarnessWorkflowUsageSummary | undefined {
  if (usage == null || typeof usage !== "object") return undefined

  const value = usage as {
    inputTokens?: unknown
    outputTokens?: unknown
  }
  const inputTokens = finiteNumber(value.inputTokens)
  const outputTokens = finiteNumber(value.outputTokens)
  if (inputTokens == null && outputTokens == null) return undefined

  return {
    ...(inputTokens != null ? { inputTokens } : {}),
    ...(outputTokens != null ? { outputTokens } : {}),
  }
}

function captureStreamResult(
  agent: HarnessWorkflowAgent,
  capture: (result: HarnessWorkflowStreamResult) => void
): HarnessWorkflowAgent {
  return {
    createSession: (options) => agent.createSession(options),
    stream: async (options) => {
      const result = await agent.stream(options)
      capture(result)
      return result
    },
    continueStream: async (options) => {
      const result = await agent.continueStream(options)
      capture(result)
      return result
    },
  }
}

/**
 * @ai-sdk/workflow-harness@1.0.54 still reads provider-style nested token
 * counts, while HarnessStreamTextResult in AI SDK 7.0.48 exposes flat
 * LanguageModelUsage. Patch the terminal result until the upstream runner
 * accepts the public StreamTextResult shape.
 */
export async function runHarnessTimeSlice(
  options: UsageCompatibilityOptions
): Promise<HarnessWorkflowState> {
  const { agent, onNativeUsage, ...timeSliceOptions } = options
  let streamResult: HarnessWorkflowStreamResult | undefined
  const state = await runHarnessAgentTimeSlice({
    ...timeSliceOptions,
    agent: captureStreamResult(agent, (result) => {
      streamResult = result
    }),
  })

  if (state.status !== "finished" || state.finalResult == null) return state

  if (state.finalResult.usage != null) {
    onNativeUsage?.()
    return state
  }

  const rawUsage = await Promise.resolve(streamResult?.totalUsage).catch(
    () => undefined
  )
  const usage = toWorkflowUsageSummary(rawUsage)
  if (usage == null) return state

  return {
    ...state,
    finalResult: {
      ...state.finalResult,
      usage,
    },
  }
}
