import { TRPCError } from "@trpc/server";
import { getDb } from "@workspace/backend/db";
import { isWorkbenchTurnSettled } from "@workspace/backend/server/stream-settlement";
import { idSchema } from "@workspace/backend/validation";
import type { TriageUIMessage } from "@workspace/triage-agent";
import type { InferUIMessageChunk } from "ai";
import { createUIMessageStreamResponse } from "ai";
import { getRun } from "workflow/api";
import { z } from "zod";

import { getSession } from "@/lib/auth-server";
import { holdStreamUntil } from "@/lib/hold-stream-until";
import { serverCaller } from "@/lib/trpc/server";

/* eslint-disable github/no-then, promise/prefer-await-to-then -- Zod catch defines a schema fallback and requires its argument. */
const startIndexSchema = z.coerce.number().int().nonnegative().catch(0);
/* eslint-enable github/no-then, promise/prefer-await-to-then */

export const GET = async (
  request: Request,
  { params }: { params: Promise<{ runId: string; turnId: string }> }
) => {
  if (!(await getSession())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { runId: requestedWorkflowRunId, turnId: rawTurnId } = await params;
  const parsedTurnId = idSchema("workbenchTurns").safeParse(rawTurnId);

  if (!parsedTurnId.success) {
    return Response.json(
      { error: "Workbench turn not found" },
      { status: 404 }
    );
  }

  const turnId = parsedTurnId.data;
  let streamInfo: { index: number; workflowRunId: string } | null;

  try {
    const caller = await serverCaller();
    streamInfo = await caller.workbenchRuns.streamInfo({
      turnId,
    });
  } catch (error) {
    const forbidden = error instanceof TRPCError && error.code === "FORBIDDEN";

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
    stream: holdStreamUntil(readable, () =>
      isWorkbenchTurnSettled(getDb(), turnId)
    ),
  });
};
