import type { TriageUIMessage } from "@workspace/triage-agent";
import { createUIMessageStreamResponse, type InferUIMessageChunk } from "ai";
import { getRun } from "workflow/api";
import { z } from "zod";

import { authorizeTriageRequest } from "@/lib/triage/auth";

const startIndexSchema = z.coerce.number().int().nonnegative().catch(0);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  if (!(await authorizeTriageRequest(request, "read"))) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { runId } = await params;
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

  const readable = run.getReadable<InferUIMessageChunk<TriageUIMessage>>({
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
