import { AppShell } from "@/components/app-shell"
import { RunView } from "@/components/run-view"

export default async function TriageRunPage({
  params,
}: {
  params: Promise<{ runId: string }>
}) {
  const { runId } = await params

  return (
    <AppShell
      flush
      breadcrumbs={[
        { label: "Software Factory", href: "/triage" },
        { label: "Triage", href: "/triage" },
        { label: "Run" },
      ]}
    >
      <RunView runId={runId} />
    </AppShell>
  )
}
