import { api } from "@workspace/backend/convex/_generated/api";

import { getToken } from "@/lib/auth-server";
import { authorizeTriageRequest } from "@/lib/triage/auth";
import {
  authenticatedTriageConvexClient,
  triageRunId,
} from "@/lib/triage/convex";
import { getHarborTriageRun } from "@/lib/triage/harbor";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const principal = await authorizeTriageRequest(request, "read");
  if (!principal) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { runId } = await params;
  try {
    if (principal.kind === "harbor") {
      const record = await getHarborTriageRun(principal.apiKey, runId);
      return record
        ? Response.json(record)
        : Response.json({ error: "Run not found." }, { status: 404 });
    }

    const token = await getToken();
    if (!token) {
      return Response.json({ error: "Not authenticated" }, { status: 401 });
    }
    const convexRunId = triageRunId(runId);
    const client = authenticatedTriageConvexClient(token);
    const [run, artifacts] = await Promise.all([
      client.query(api.runs.get, { runId: convexRunId }),
      client.query(api.runs.artifactsForRun, { runId: convexRunId }),
    ]);
    return run
      ? Response.json({ artifacts, run })
      : Response.json({ error: "Run not found." }, { status: 404 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 }
    );
  }
}
