import type { TriageUIMessage } from "@workspace/triage-agent";
import type { InferUIMessageChunk } from "ai";
import { getWorkflowMetadata } from "workflow";
import { getRun } from "workflow/api";

import { findFinalResponse } from "@/components/transcript/parts";
import { reduceTranscriptChunks } from "@/workflows/workbench/reduce-transcript";
/* eslint-disable no-await-in-loop -- Stream reads, polling, and state transitions must complete in order before the next iteration. */

const MAX_TRANSCRIPT_ARGUMENT_BYTES = 8 * 1024 * 1024;

export const snapshotWorkbenchTranscript = async (
  turnIndex: number
): Promise<{
  finalResponse?: string;
  messages?: TriageUIMessage[];
} | null> => {
  "use step";

  let finalResponse: string | undefined;

  try {
    const { workflowRunId } = getWorkflowMetadata();
    const run = getRun(workflowRunId);

    const readable = run.getReadable<InferUIMessageChunk<TriageUIMessage>>({
      namespace: `workbench-turn-${turnIndex}`,
      startIndex: 0,
    });

    const tailIndex = await readable.getTailIndex();
    const reader = readable.getReader();
    const chunks: InferUIMessageChunk<TriageUIMessage>[] = [];

    try {
      for (let index = 0; index <= tailIndex; index += 1) {
        const result = await reader.read();

        if (result.done) {
          break;
        }

        chunks.push(result.value);
      }
    } finally {
      await reader.cancel();
    }

    const messages = await reduceTranscriptChunks(chunks);
    finalResponse = findFinalResponse(messages)?.text ?? "";
    const serialized = JSON.stringify(messages);

    if (
      new TextEncoder().encode(serialized).byteLength >
      MAX_TRANSCRIPT_ARGUMENT_BYTES
    ) {
      return { finalResponse };
    }

    return { finalResponse, messages };
  } catch {
    return finalResponse === undefined ? null : { finalResponse };
  }
};
