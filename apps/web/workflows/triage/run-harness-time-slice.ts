import {
  type HarnessWorkflowAgent,
  type HarnessWorkflowState,
  type HarnessWorkflowStreamResult,
  type HarnessWorkflowUsageSummary,
  type RunHarnessAgentTimeSliceOptions,
  runHarnessAgentTimeSlice,
} from "@ai-sdk/workflow-harness";

type UsageCompatibilityOptions = Omit<
  RunHarnessAgentTimeSliceOptions,
  "agent"
> & {
  agent: HarnessWorkflowAgent;
  onNativeUsage?: () => void;
};

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function toWorkflowUsageSummary(
  usage: unknown
): HarnessWorkflowUsageSummary | undefined {
  if (usage === null || usage === undefined || typeof usage !== "object") {
    return;
  }

  const value = usage as {
    inputTokens?: unknown;
    outputTokens?: unknown;
  };
  const inputTokens = finiteNumber(value.inputTokens);
  const outputTokens = finiteNumber(value.outputTokens);
  if (inputTokens === undefined && outputTokens === undefined) {
    return;
  }

  return {
    ...(inputTokens === undefined ? {} : { inputTokens }),
    ...(outputTokens === undefined ? {} : { outputTokens }),
  };
}

function captureStreamResult(
  agent: HarnessWorkflowAgent,
  capture: (result: HarnessWorkflowStreamResult) => void,
  captureError: (error: string) => void
): HarnessWorkflowAgent {
  const observe = (
    result: HarnessWorkflowStreamResult
  ): HarnessWorkflowStreamResult => ({
    finishReason: result.finishReason,
    totalUsage: result.totalUsage,
    toUIMessageStream: () =>
      result.toUIMessageStream().pipeThrough(
        new TransformStream({
          transform(chunk, controller) {
            if (chunk.type === "error") {
              const errorText = (chunk as { errorText?: unknown }).errorText;
              if (typeof errorText === "string" && errorText.length > 0) {
                captureError(errorText);
              }
            }
            controller.enqueue(chunk);
          },
        })
      ),
  });

  return {
    continueStream: async (options) => {
      const result = observe(await agent.continueStream(options));
      capture(result);
      return result;
    },
    createSession: (options) => agent.createSession(options),
    stream: async (options) => {
      const result = observe(await agent.stream(options));
      capture(result);
      return result;
    },
  };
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
  const { agent, onNativeUsage, ...timeSliceOptions } = options;
  let streamResult: HarnessWorkflowStreamResult | undefined;
  let harnessError: string | undefined;
  const state = await runHarnessAgentTimeSlice({
    ...timeSliceOptions,
    agent: captureStreamResult(
      agent,
      (result) => {
        streamResult = result;
      },
      (error) => {
        harnessError ??= error;
      }
    ),
  });

  if (state.status === "failed" && harnessError !== undefined) {
    return { ...state, error: harnessError };
  }

  if (
    state.status !== "finished" ||
    state.finalResult === null ||
    state.finalResult === undefined
  ) {
    return state;
  }

  if (
    state.finalResult.usage !== null &&
    state.finalResult.usage !== undefined
  ) {
    onNativeUsage?.();
    return state;
  }

  const rawUsage = await Promise.resolve(streamResult?.totalUsage).catch(
    () => undefined
  );
  const usage = toWorkflowUsageSummary(rawUsage);
  if (usage === undefined) {
    return state;
  }

  return {
    ...state,
    finalResult: {
      ...state.finalResult,
      usage,
    },
  };
}
