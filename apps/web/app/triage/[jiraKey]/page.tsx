import { AppShell } from "@/components/app-shell";
import { TicketDashboard } from "@/components/ticket-dashboard";
import { getAllHarnessAvailability } from "@/lib/triage/harness-availability";
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

const TicketDashboardPage = async ({
  params,
}: {
  params: Promise<{ jiraKey: string }>;
}) => {
  const { jiraKey } = await params;

  const [harnessAvailability] = await Promise.all([
    getAllHarnessAvailability(),
    prefetch(trpc.tickets.dashboard.queryOptions({ jiraKey })),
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
      <HydrateClient>
        <TicketDashboard
          harnessAvailability={harnessAvailability}
          jiraKey={jiraKey}
        />
      </HydrateClient>
    </AppShell>
  );
};

export default TicketDashboardPage;
