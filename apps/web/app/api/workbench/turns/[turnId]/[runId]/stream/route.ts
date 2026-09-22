import { api } from "@workspace/backend/convex/_generated/api";
import { idSchema } from "@workspace/backend/validation";
import type { TriageUIMessage } from "@workspace/triage-agent";
import type { InferUIMessageChunk } from "ai";
import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";
import { z } from "zod";

import { getToken } from "@/lib/auth-server";
import { convexClient } from "@/lib/convex";

/* eslint-disable github/no-then, promise/prefer-await-to-then -- Zod catch defines a schema fallback and requires its argument. */
const startIndexSchema = z.coerce.number().int().nonnegative().catch(0);
/* eslint-enable github/no-then, promise/prefer-await-to-then */

export const GET = async (
  request: Request,
  { params }: { params: Promise<{ runId: string; turnId: string }> }
) => {
  const token = await getToken();

  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { runId: requestedWorkflowRunId, turnId } = await params;
  let streamInfo: { index: number; workflowRunId: string } | null;

  try {
    streamInfo = await convexClient(token).query(api.workbenchRuns.streamInfo, {
      turnId: idSchema("workbenchTurns").parse(turnId),
    });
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
};
