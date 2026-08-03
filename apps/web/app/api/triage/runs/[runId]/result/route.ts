import type { HarnessWorkflowFinalResult } from "@ai-sdk/workflow-harness";
import { getRun } from "workflow/api";

import { authorizeTriageRequest } from "@/lib/triage/auth";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  if (!(await authorizeTriageRequest(request, "read"))) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { runId } = await params;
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
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
