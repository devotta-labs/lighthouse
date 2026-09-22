import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { StageTranscriptView } from "@/components/stage-transcript-view";
import { runStageRouteParamsSchema } from "@/lib/triage/run-route-params";
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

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
  await prefetch(trpc.runs.watch.queryOptions({ runId }));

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
      <HydrateClient>
        <StageTranscriptView jiraKey={jiraKey} runId={runId} stage={stage} />
      </HydrateClient>
    </AppShell>
  );
};

export default TriageStagePage;
