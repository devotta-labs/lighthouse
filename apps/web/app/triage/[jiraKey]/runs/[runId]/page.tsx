import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { AppShell } from "@/components/app-shell";
import { RunView } from "@/components/run-view";
import { preloadAuthQuery } from "@/lib/auth-server";

export default async function TriageRunPage({
  params,
}: {
  params: Promise<{ jiraKey: string; runId: string }>;
}) {
  const { jiraKey, runId } = await params;
  const preloadedRun = await preloadAuthQuery(api.runs.watch, {
    runId: runId as Id<"triageRuns">,
  });

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { href: "/triage", label: "Triage" },
        { href: `/triage/${jiraKey}`, label: jiraKey },
        { label: "Run" },
      ]}
      flush
    >
      <RunView preloadedRun={preloadedRun} runId={runId} />
    </AppShell>
  );
}
