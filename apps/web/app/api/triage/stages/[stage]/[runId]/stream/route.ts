import type {
  TriageUIMessage,
  VerifierUIMessage,
} from "@workspace/triage-agent";
import { createUIMessageStreamResponse, type InferUIMessageChunk } from "ai";
import { getRun } from "workflow/api";
import { z } from "zod";

import { authorizeTriageWorkflowRequest } from "@/lib/triage/auth";

const startIndexSchema = z.coerce.number().int().nonnegative().catch(0);
const stageSchema = z.enum(["verifier", "triage"]);
type StageMessage = TriageUIMessage | VerifierUIMessage;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string; stage: string }> }
) {
  const { runId, stage: rawStage } = await params;
  if (!(await authorizeTriageWorkflowRequest(request, runId))) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const stage = stageSchema.safeParse(rawStage);
  if (!stage.success) {
    return Response.json({ error: "Unknown triage stage" }, { status: 404 });
  }
  const startIndex = startIndexSchema.parse(
    new URL(request.url).searchParams.get("startIndex")
  );

  const run = getRun(runId);
  if (!(await run.exists)) {
    return Response.json(
      { error: `Unknown workflow run: ${runId}` },
      { status: 404 }
    );
  }

  const readable = run.getReadable<InferUIMessageChunk<StageMessage>>({
    namespace: stage.data,
    startIndex,
  });
  const tailIndex = await readable.getTailIndex();

  return createUIMessageStreamResponse({
    headers: {
      "x-workflow-run-id": runId,
      "x-workflow-stream-tail-index": String(tailIndex),
    },
    stream: readable,
  });
}
