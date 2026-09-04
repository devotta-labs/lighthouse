import { api } from "@workspace/backend/convex/_generated/api";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { RunDashboard } from "@/components/run-dashboard";
import { preloadAuthQuery } from "@/lib/auth-server";
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability";
import { runRouteParamsSchema } from "@/lib/triage/run-route-params";

export default async function TriageRunPage({
  params,
}: {
  params: Promise<{ jiraKey: string; runId: string }>;
}) {
  const parsedParams = runRouteParamsSchema.safeParse(await params);
  if (!parsedParams.success) {
    notFound();
  }
  const { jiraKey, runId } = parsedParams.data;
  const [codexAvailability, preloadedRun] = await Promise.all([
    getExecutionHarnessAvailability("codex"),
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
        isCodexConfigured={codexAvailability.available}
        jiraKey={jiraKey}
        preloadedRun={preloadedRun}
        runId={runId}
      />
    </AppShell>
  );
}
