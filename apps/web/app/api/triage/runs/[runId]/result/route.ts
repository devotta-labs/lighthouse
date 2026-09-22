import type { HarnessWorkflowFinalResult } from "@ai-sdk/workflow-harness";
import { getRun } from "workflow/api";
import { captureAppError } from "@/lib/telemetry/client";

import { authorizeTriageWorkflowRequest } from "@/lib/triage/auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const { runId } = await params;
  if (!(await authorizeTriageWorkflowRequest(request, runId))) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const run = getRun<HarnessWorkflowFinalResult>(runId);
  if (!(await run.exists)) {
    return Response.json(
      { error: `Unknown workflow run: ${runId}` },
      { status: 404 }
    );
  }

  try {
    const [result, createdAt, startedAt, completedAt] = await Promise.all([
      run.returnValue,
      run.createdAt,
      run.startedAt,
      run.completedAt,
    ]);
    return Response.json({
      completedAt: completedAt?.toISOString(),
      createdAt: createdAt.toISOString(),
      result,
      startedAt: startedAt?.toISOString(),
    });
  } catch (error) {
    captureAppError(error);
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
