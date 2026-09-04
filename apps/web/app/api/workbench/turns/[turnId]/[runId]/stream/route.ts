import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { TriageUIMessage } from "@workspace/triage-agent";
import { createUIMessageStreamResponse, type InferUIMessageChunk } from "ai";
import { getRun } from "workflow/api";
import { z } from "zod";

import { getToken } from "@/lib/auth-server";
import { workbenchConvexClient } from "@/lib/workbench/convex";

const startIndexSchema = z.coerce.number().int().nonnegative().catch(0);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string; turnId: string }> }
) {
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const { runId: requestedWorkflowRunId, turnId } = await params;
  let streamInfo: { index: number; workflowRunId: string } | null;
  try {
    streamInfo = await workbenchConvexClient(token).query(
      api.workbenchRuns.streamInfo,
      { turnId: turnId as Id<"workbenchTurns"> }
    );
  } catch (error) {
    const forbidden = String(error).includes("Forbidden");
    return Response.json(
      { error: forbidden ? "Forbidden" : "Workbench turn not found" },
      { status: forbidden ? 403 : 404 }
    );
  }
  if (!streamInfo || streamInfo.workflowRunId !== requestedWorkflowRunId) {
    return Response.json({ error: "Workflow run not found" }, { status: 404 });
  }
  const startIndex = startIndexSchema.parse(
    new URL(request.url).searchParams.get("startIndex")
  );
  const run = getRun(streamInfo.workflowRunId);
  if (!(await run.exists)) {
    return Response.json({ error: "Workflow run not found" }, { status: 404 });
  }
  const readable = run.getReadable<InferUIMessageChunk<TriageUIMessage>>({
    namespace: `workbench-turn-${streamInfo.index}`,
    startIndex,
  });
  const tailIndex = await readable.getTailIndex();
  return createUIMessageStreamResponse({
    headers: {
      "x-workflow-run-id": streamInfo.workflowRunId,
      "x-workflow-stream-tail-index": String(tailIndex),
    },
    stream: readable,
  });
}
