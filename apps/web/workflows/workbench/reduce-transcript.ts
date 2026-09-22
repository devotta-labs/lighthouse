import type { TriageUIMessage } from "@workspace/triage-agent";
import type { InferUIMessageChunk } from "ai";
import { readUIMessageStream } from "ai";

export const reduceTranscriptChunks = async (
  chunks: InferUIMessageChunk<TriageUIMessage>[]
): Promise<TriageUIMessage[]> => {
  const stream = new ReadableStream<InferUIMessageChunk<TriageUIMessage>>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(chunk);
      }

      controller.close();
    },
  });

  const messages = new Map<string, TriageUIMessage>();

  for await (const message of readUIMessageStream<TriageUIMessage>({
    stream,
  })) {
    messages.set(message.id, message);
  }

  return [...messages.values()];
};
