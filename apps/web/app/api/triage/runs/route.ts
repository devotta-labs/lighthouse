import type { ExecutionHarnessProvider } from "@workspace/triage-agent";

import { getTriagePrincipal } from "@/lib/triage/auth";
import { startTriageRun } from "@/lib/triage/start-run";

function isExecutionHarnessProvider(
  value: unknown
): value is ExecutionHarnessProvider {
  return value === "claude-code" || value === "codex";
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as {
    jiraKey?: unknown;
    harness?: unknown;
    rerunNote?: unknown;
    sandboxName?: unknown;
    skipVerifier?: unknown;
  } | null;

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
    );
  }

  if (
    body.rerunNote !== undefined &&
    (typeof body.rerunNote !== "string" || body.rerunNote.trim().length === 0)
  ) {
    return Response.json({ error: "Invalid rerun note." }, { status: 400 });
  }
  if (
    body.skipVerifier !== undefined &&
    typeof body.skipVerifier !== "boolean"
  ) {
    return Response.json(
      { error: "skipVerifier must be a boolean." },
      { status: 400 }
    );
  }

  if (
    body.sandboxName !== undefined &&
    (typeof body.sandboxName !== "string" ||
      !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(body.sandboxName))
  ) {
    return Response.json(
      { error: "Invalid Harbor sandbox name." },
      { status: 400 }
    );
  }

  const principal = await getTriagePrincipal(request);
  if (!principal) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  if (body.sandboxName && principal.kind !== "harbor") {
    return Response.json(
      { error: "Harbor sandbox handoff requires a Harbor API key." },
      { status: 403 }
    );
  }

  const started = await startTriageRun(
    body.jiraKey,
    body.harness,
    {
      harborApiKey: principal.kind === "harbor" ? principal.apiKey : undefined,
      rerunNote: body.rerunNote as string | undefined,
      sandboxName: body.sandboxName,
      skipVerifier: body.skipVerifier as boolean | undefined,
    },
    principal.kind === "user" ? principal.authToken : undefined
  );
  if (!started.ok) {
    return Response.json(
      { error: started.error },
      {
        status: started.error === "Not authenticated" ? 401 : 400,
      }
    );
  }

  return Response.json(
    {
      convexRunId: started.convexRunId,
      workflowRunId: started.workflowRunId,
    },
    { headers: { "x-workflow-run-id": started.workflowRunId } }
  );
}
