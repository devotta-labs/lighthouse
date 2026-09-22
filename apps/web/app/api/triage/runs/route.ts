import { triageRunRequestSchema } from "@workspace/backend/triage-schemas";

import { getTriagePrincipal } from "@/lib/triage/auth";
import { startTriageRun } from "@/lib/triage/start-run";

export const POST = async (request: Request) => {
  const parsed = triageRunRequestSchema.safeParse(
    await (async () => {
      try {
        return await request.json();
      } catch {
        return null;
      }
    })()
  );

  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];

    const messages = new Map(
      Object.entries({
        rerunNote: "Invalid rerun note.",
        sandboxName: "Invalid Harbor sandbox name.",
        skipVerifier: "skipVerifier must be a boolean.",
      })
    );

    return Response.json(
      {
        error:
          messages.get(String(field)) ||
          "Request body must include a jiraKey and a claude-code or codex harness.",
      },
      { status: 400 }
    );
  }

  const body = parsed.data;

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
      rerunNote: body.rerunNote,
      sandboxName: body.sandboxName,
      skipVerifier: body.skipVerifier,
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
};
