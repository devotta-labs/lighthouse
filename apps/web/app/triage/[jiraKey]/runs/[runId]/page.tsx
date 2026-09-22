import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { RunDashboard } from "@/components/run-dashboard";
import { getAllHarnessAvailability } from "@/lib/triage/harness-availability";
import { runRouteParamsSchema } from "@/lib/triage/run-route-params";
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

const TriageRunPage = async ({
  params,
}: {
  params: Promise<{ jiraKey: string; runId: string }>;
}) => {
  const parsedParams = runRouteParamsSchema.safeParse(await params);

  if (!parsedParams.success) {
    notFound();
  }

  const { jiraKey, runId } = parsedParams.data;

  const [harnessAvailability] = await Promise.all([
    getAllHarnessAvailability(),
    prefetch(trpc.runs.watch.queryOptions({ runId })),
  ]);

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
      <HydrateClient>
        <RunDashboard
          harnessAvailability={harnessAvailability}
          jiraKey={jiraKey}
          runId={runId}
        />
      </HydrateClient>
    </AppShell>
  );
};

export default TriageRunPage;
