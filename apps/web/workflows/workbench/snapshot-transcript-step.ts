import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { WORKBENCH_LIMITS } from "@workspace/backend/workbench";
import type { TriageUIMessage } from "@workspace/triage-agent";
import type { InferUIMessageChunk } from "ai";
import { getWorkflowMetadata } from "workflow";
import { getRun } from "workflow/api";
import { findFinalResponse } from "@/components/transcript/parts";
import { convexClient } from "@/lib/convex";
import { reduceTranscriptChunks } from "@/workflows/workbench/reduce-transcript";

export async function snapshotWorkbenchTranscript(
  input: {
    turnId: Id<"workbenchTurns">;
    workflowToken: string;
  },
  turnIndex: number
): Promise<{
  finalResponse?: string;
  storageId?: Id<"_storage">;
} | null> {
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
      WORKBENCH_LIMITS.transcriptBytes
    ) {
      return finalResponse === undefined ? null : { finalResponse };
    }
    const uploadUrl = await convexClient().mutation(
      api.workbenchRuns.generateTranscriptUploadUrl,
      {
        turnId: input.turnId,
        workflowToken: input.workflowToken,
      }
    );
    const response = await fetch(uploadUrl, {
      body: serialized,
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    if (!response.ok) {
      return finalResponse === undefined ? null : { finalResponse };
    }
    const body: unknown = await response.json();
    if (
      !body ||
      typeof body !== "object" ||
      !("storageId" in body) ||
      typeof body.storageId !== "string"
    ) {
      return finalResponse === undefined ? null : { finalResponse };
    }
    return { finalResponse, storageId: body.storageId as Id<"_storage"> };
  } catch {
    return finalResponse === undefined ? null : { finalResponse };
  }
}
