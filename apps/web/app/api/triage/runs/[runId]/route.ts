import { getTriagePrincipal } from "@/lib/triage/auth";
import { getHarborTriageRun, HarborRequestError } from "@/lib/triage/harbor";
import { triageRunId } from "@/lib/triage/run-sinks";
import { serverCaller } from "@/lib/trpc/server";

export const GET = async (
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) => {
  const principal = await getTriagePrincipal(request);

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

    const convexRunId = triageRunId(runId);
    const caller = await serverCaller();

    const [run, artifacts] = await Promise.all([
      caller.runs.get({ runId: convexRunId }),
      caller.runs.artifactsForRun({ runId: convexRunId }),
    ]);

    return run
      ? Response.json({ artifacts, run })
      : Response.json({ error: "Run not found." }, { status: 404 });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: error instanceof HarborRequestError ? error.status : 400 }
    );
  }
};
