import { api } from "@workspace/backend/convex/_generated/api";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { StageTranscriptView } from "@/components/stage-transcript-view";
import { preloadAuthQuery } from "@/lib/auth-server";
import { runStageRouteParamsSchema } from "@/lib/triage/run-route-params";

const TriageStagePage = async ({
  params,
}: {
  params: Promise<{ jiraKey: string; runId: string; stage: string }>;
}) => {
  const parsed = runStageRouteParamsSchema.safeParse(await params);

  if (!parsed.success) {
    notFound();
  }

  const { jiraKey, runId, stage } = parsed.data;
  const preloadedRun = await preloadAuthQuery(api.runs.watch, { runId });

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { href: "/triage", label: "Triage" },
        { href: `/triage/${jiraKey}`, label: jiraKey },
        { href: `/triage/${jiraKey}/runs/${runId}`, label: "Run" },
        { label: stage === "verifier" ? "Quality check" : "Reproduction" },
      ]}
      flush
    >
      <StageTranscriptView
        jiraKey={jiraKey}
        preloadedRun={preloadedRun}
        runId={runId}
        stage={stage}
      />
    </AppShell>
  );
};

export default TriageStagePage;
