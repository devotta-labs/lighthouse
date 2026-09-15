import {
  type HarnessWorkflowAgent,
  type HarnessWorkflowState,
  type HarnessWorkflowStreamResult,
  type RunHarnessAgentTimeSliceOptions,
  runHarnessAgentTimeSlice,
} from "@ai-sdk/workflow-harness";

type RunHarnessTimeSliceOptions = Omit<
  RunHarnessAgentTimeSliceOptions,
  "agent"
> & {
  agent: HarnessWorkflowAgent;
};

function captureStreamError(
  agent: HarnessWorkflowAgent,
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
              const { errorText } = chunk;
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
    continueStream: async (options) =>
      observe(await agent.continueStream(options)),
    createSession: (options) => agent.createSession(options),
    stream: async (options) => observe(await agent.stream(options)),
  };
}

/**
 * Surfaces the underlying harness error text. The upstream runner collapses
 * stream errors to a generic message, so the real `errorText` is captured
 * while it flows through and written back onto the failed state.
 */
export async function runHarnessTimeSlice(
  options: RunHarnessTimeSliceOptions
): Promise<HarnessWorkflowState> {
  const { agent, ...timeSliceOptions } = options;
  let harnessError: string | undefined;
  const state = await runHarnessAgentTimeSlice({
    ...timeSliceOptions,
    agent: captureStreamError(agent, (error) => {
      harnessError ??= error;
    }),
  });

  if (state.status === "failed" && harnessError !== undefined) {
    return { ...state, error: harnessError };
  }

  return state;
}
