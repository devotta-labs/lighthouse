import {
  runHarnessAgentTimeSlice,
  type HarnessWorkflowAgent,
  type HarnessWorkflowChunk,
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
  activityNow?: () => number
}

const ACTIVITY_THROTTLE_MS = 5_000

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

export function addActivityTimestamps(
  result: HarnessWorkflowStreamResult,
  now: () => number
): HarnessWorkflowStreamResult {
  let lastEmittedAt = Number.NEGATIVE_INFINITY
  let lastChunkAt = Number.NEGATIVE_INFINITY

  return {
    ...result,
    toUIMessageStream: () =>
      result.toUIMessageStream().pipeThrough(
        new TransformStream<HarnessWorkflowChunk, HarnessWorkflowChunk>({
          transform(chunk, controller) {
            lastChunkAt = now()
            controller.enqueue(chunk)
            if (lastChunkAt - lastEmittedAt >= ACTIVITY_THROTTLE_MS) {
              controller.enqueue({
                type: "data-activity",
                data: { at: lastChunkAt },
              })
              lastEmittedAt = lastChunkAt
            }
          },
          flush(controller) {
            if (lastChunkAt > lastEmittedAt) {
              controller.enqueue({
                type: "data-activity",
                data: { at: lastChunkAt },
              })
            }
          },
        })
      ),
  }
}

function captureStreamResult(
  agent: HarnessWorkflowAgent,
  capture: (result: HarnessWorkflowStreamResult) => void,
  now: () => number
): HarnessWorkflowAgent {
  return {
    createSession: (options) => agent.createSession(options),
    stream: async (options) => {
      const result = await agent.stream(options)
      const wrapped = addActivityTimestamps(result, now)
      capture(wrapped)
      return wrapped
    },
    continueStream: async (options) => {
      const result = await agent.continueStream(options)
      const wrapped = addActivityTimestamps(result, now)
      capture(wrapped)
      return wrapped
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
  const {
    agent,
    onNativeUsage,
    activityNow = Date.now,
    ...timeSliceOptions
  } = options
  let streamResult: HarnessWorkflowStreamResult | undefined
  const state = await runHarnessAgentTimeSlice({
    ...timeSliceOptions,
    agent: captureStreamResult(
      agent,
      (result) => {
        streamResult = result
      },
      activityNow
    ),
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
