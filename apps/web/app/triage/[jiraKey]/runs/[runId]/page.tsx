import { api } from "@workspace/backend/convex/_generated/api";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { RunDashboardPrototype } from "@/components/prototypes/run-dashboard/run-dashboard-prototype";
import { RunView } from "@/components/run-view";
import { preloadAuthQuery } from "@/lib/auth-server";
import { runRouteParamsSchema } from "@/lib/triage/run-route-params";

const SHOW_RUN_DASHBOARD_PROTOTYPE = process.env.NODE_ENV !== "production";

export default async function TriageRunPage({
  params,
  searchParams,
}: {
  params: Promise<{ jiraKey: string; runId: string }>;
  searchParams: Promise<{ variant?: string }>;
}) {
  const parsedParams = runRouteParamsSchema.safeParse(await params);
  if (!parsedParams.success) {
    notFound();
  }
  const { jiraKey, runId } = parsedParams.data;
  const { variant } = await searchParams;
  if (SHOW_RUN_DASHBOARD_PROTOTYPE && typeof variant === "string") {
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
        <div className="h-full overflow-y-auto">
          <RunDashboardPrototype jiraKey={jiraKey} />
        </div>
      </AppShell>
    );
  }
  const preloadedRun = await preloadAuthQuery(api.runs.watch, {
    runId,
  });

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
      <RunView preloadedRun={preloadedRun} runId={runId} />
    </AppShell>
  );
}
