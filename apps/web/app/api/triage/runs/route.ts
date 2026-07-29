import type { ExecutionHarnessProvider } from "@workspace/triage-agent"

import { startTriageRun } from "@/lib/triage/start-run"

function isExecutionHarnessProvider(
  value: unknown
): value is ExecutionHarnessProvider {
  return value === "claude-code" || value === "codex"
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    jiraKey?: unknown
    harness?: unknown
    sandboxName?: unknown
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

  if (
    body.sandboxName !== undefined &&
    (typeof body.sandboxName !== "string" ||
      !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(body.sandboxName))
  ) {
    return Response.json(
      { error: "Invalid Harbor sandbox name." },
      { status: 400 }
    )
  }

  if (body.sandboxName) {
    const expectedToken = process.env.TRIAGE_HARBOR_ENVIRONMENT_TOKEN
    const suppliedToken = request.headers
      .get("authorization")
      ?.replace(/^Bearer\s+/i, "")
    if (!expectedToken || suppliedToken !== expectedToken) {
      return Response.json(
        { error: "Harbor sandbox handoff is not authorized." },
        { status: 403 }
      )
    }
  }

  const started = await startTriageRun(body.jiraKey, body.harness, {
    sandboxName: body.sandboxName,
  })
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
