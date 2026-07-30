import type { HarnessWorkflowFinalResult } from "@ai-sdk/workflow-harness"
import { getRun } from "workflow/api"

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const { runId } = await params
  const run = getRun<HarnessWorkflowFinalResult>(runId)
  if (!(await run.exists)) {
    return Response.json(
      { error: `Unknown workflow run: ${runId}` },
      { status: 404 }
    )
  }

  try {
    const [result, createdAt, startedAt, completedAt] = await Promise.all([
      run.returnValue,
      run.createdAt,
      run.startedAt,
      run.completedAt,
    ])
    return Response.json({
      result,
      createdAt: createdAt.toISOString(),
      startedAt: startedAt?.toISOString(),
      completedAt: completedAt?.toISOString(),
    })
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    )
  }
}
