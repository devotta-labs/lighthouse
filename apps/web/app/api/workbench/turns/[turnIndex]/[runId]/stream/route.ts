import type { TriageUIMessage } from "@workspace/triage-agent";
import { createUIMessageStreamResponse, type InferUIMessageChunk } from "ai";
import { getRun } from "workflow/api";
import { z } from "zod";

import { isAuthenticated } from "@/lib/auth-server";

const startIndexSchema = z.coerce.number().int().nonnegative().catch(0);
const turnIndexSchema = z.coerce.number().int().positive();

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string; turnIndex: string }> }
) {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const { runId, turnIndex: rawTurnIndex } = await params;
  const turnIndex = turnIndexSchema.safeParse(rawTurnIndex);
  if (!turnIndex.success) {
    return Response.json({ error: "Invalid turn index" }, { status: 404 });
  }
  const startIndex = startIndexSchema.parse(
    new URL(request.url).searchParams.get("startIndex")
  );
  const run = getRun(runId);
  if (!(await run.exists)) {
    return Response.json({ error: "Workflow run not found" }, { status: 404 });
  }
  const readable = run.getReadable<InferUIMessageChunk<TriageUIMessage>>({
    namespace: `workbench-turn-${turnIndex.data}`,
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
