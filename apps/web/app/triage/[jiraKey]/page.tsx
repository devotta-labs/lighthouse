import { api } from "@workspace/backend/convex/_generated/api";
import { AppShell } from "@/components/app-shell";
import { TicketDashboard } from "@/components/ticket-dashboard";
import { preloadAuthQuery } from "@/lib/auth-server";
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability";

export default async function TicketDashboardPage({
  params,
}: {
  params: Promise<{ jiraKey: string }>;
}) {
  const { jiraKey } = await params;
  const [codexAvailability, preloadedDashboard] = await Promise.all([
    getExecutionHarnessAvailability("codex"),
    preloadAuthQuery(api.tickets.dashboard, { jiraKey }),
  ]);

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { href: "/triage", label: "Triage" },
        { label: jiraKey },
      ]}
      flush
    >
      <TicketDashboard
        isCodexConfigured={codexAvailability.available}
        jiraKey={jiraKey}
        preloadedDashboard={preloadedDashboard}
      />
    </AppShell>
  );
}
