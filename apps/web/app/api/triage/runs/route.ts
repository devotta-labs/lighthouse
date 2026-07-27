import { startTriageRun } from "@/lib/triage/start-run"

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    jiraKey?: unknown
  } | null

  if (typeof body?.jiraKey !== "string") {
    return Response.json(
      { error: "Request body must be { jiraKey: string }." },
      { status: 400 }
    )
  }

  const started = await startTriageRun(body.jiraKey)
  if (!started.ok) {
    return Response.json({ error: started.error }, { status: 400 })
  }

  return Response.json(
    {
      convexRunId: started.convexRunId,
      workflowRunId: started.workflowRunId,
    },
    { headers: { "x-workflow-run-id": started.workflowRunId } }
  )
}
