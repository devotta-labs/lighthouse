import { AppShell } from "@/components/app-shell";
import { RunView } from "@/components/run-view";

export default async function TriageRunPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Software Factory" },
        { href: "/triage", label: "Triage" },
        { label: "Run" },
      ]}
      flush
    >
      <RunView runId={runId} />
    </AppShell>
  );
}
