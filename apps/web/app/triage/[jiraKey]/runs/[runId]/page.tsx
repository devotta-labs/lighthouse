import { AppShell } from "@/components/app-shell";
import { RunView } from "@/components/run-view";

export default async function TriageRunPage({
  params,
}: {
  params: Promise<{ jiraKey: string; runId: string }>;
}) {
  const { jiraKey, runId } = await params;

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Software Factory" },
        { href: "/triage", label: "Triage" },
        { href: `/triage/${jiraKey}`, label: jiraKey },
        { label: "Run" },
      ]}
      flush
    >
      <RunView runId={runId} />
    </AppShell>
  );
}
