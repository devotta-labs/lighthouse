import { AppShell } from "@/components/app-shell";
import { TicketDashboard } from "@/components/ticket-dashboard";
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability";

export default async function TicketDashboardPage({
  params,
}: {
  params: Promise<{ jiraKey: string }>;
}) {
  const [{ jiraKey }, codexAvailability] = await Promise.all([
    params,
    getExecutionHarnessAvailability("codex"),
  ]);

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Software Factory" },
        { href: "/triage", label: "Triage" },
        { label: jiraKey },
      ]}
      flush
    >
      <TicketDashboard
        isCodexConfigured={codexAvailability.available}
        jiraKey={jiraKey}
      />
    </AppShell>
  );
}
