import { AppShell } from "@/components/app-shell";
import { DashboardPrototype } from "@/components/dashboard-prototype/dashboard-prototype";

export default async function TicketDashboardPrototypePage({
  params,
}: {
  params: Promise<{ jiraKey: string }>;
}) {
  const { jiraKey } = await params;

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Software Factory" },
        { href: "/triage", label: "Triage" },
        { label: jiraKey },
      ]}
      flush
    >
      <DashboardPrototype jiraKey={jiraKey} />
    </AppShell>
  );
}
