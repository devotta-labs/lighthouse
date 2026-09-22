import { api } from "@workspace/backend/convex/_generated/api";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { RunDashboard } from "@/components/run-dashboard";
import { preloadAuthQuery } from "@/lib/auth-server";
import { getAllHarnessAvailability } from "@/lib/triage/harness-availability";
import { runRouteParamsSchema } from "@/lib/triage/run-route-params";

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

  const [harnessAvailability, preloadedRun] = await Promise.all([
    getAllHarnessAvailability(),
    preloadAuthQuery(api.runs.watch, { runId }),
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
      <RunDashboard
        harnessAvailability={harnessAvailability}
        jiraKey={jiraKey}
        preloadedRun={preloadedRun}
        runId={runId}
      />
    </AppShell>
  );
};

export default TriageRunPage;
