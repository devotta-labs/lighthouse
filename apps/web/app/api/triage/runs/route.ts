import type { ExecutionHarnessProvider } from "@workspace/triage-agent"

import { authorizeTriageRequest } from "@/lib/triage/auth"
import { startTriageRun } from "@/lib/triage/start-run"

function isExecutionHarnessProvider(
  value: unknown
): value is ExecutionHarnessProvider {
  return value === "claude-code" || value === "codex"
}

export async function POST(request: Request) {
  const authorization = await authorizeTriageRequest(request)
  if (!authorization) {
    return Response.json({ error: "Not authenticated" }, { status: 401 })
  }

  const body = (await request.json().catch(() => null)) as {
    jiraKey?: unknown
    harness?: unknown
  } | null

  if (
    typeof body?.jiraKey !== "string" ||
    !isExecutionHarnessProvider(body.harness)
  ) {
    return Response.json(
      {
        error:
          "Request body must include a jiraKey and a claude-code or codex harness.",
      },
      { status: 400 }
    )
  }

  const started = await startTriageRun(
    body.jiraKey,
    body.harness,
    authorization.workflowSecret
  )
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
