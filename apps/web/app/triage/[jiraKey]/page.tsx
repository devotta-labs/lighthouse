import { api } from "@workspace/backend/convex/_generated/api";

import { AppShell } from "@/components/app-shell";
import { TicketDashboard } from "@/components/ticket-dashboard";
import { preloadAuthQuery } from "@/lib/auth-server";
import { getAllHarnessAvailability } from "@/lib/triage/harness-availability";

const TicketDashboardPage = async ({
  params,
}: {
  params: Promise<{ jiraKey: string }>;
}) => {
  const { jiraKey } = await params;

  const [harnessAvailability, preloadedDashboard] = await Promise.all([
    getAllHarnessAvailability(),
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
        harnessAvailability={harnessAvailability}
        jiraKey={jiraKey}
        preloadedDashboard={preloadedDashboard}
      />
    </AppShell>
  );
};

export default TicketDashboardPage;
