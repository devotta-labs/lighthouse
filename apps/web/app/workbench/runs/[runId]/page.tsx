import { api } from "@workspace/backend/convex/_generated/api";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { WorkbenchRun } from "@/components/workbench-run";
import { preloadAuthQuery } from "@/lib/auth-server";

export default async function WorkbenchRunPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const { runId } = await params;
  if (!runId) {
    notFound();
  }
  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { href: "/workbench", label: "Workbench" },
        { label: "Run" },
      ]}
      flush
    >
      <Suspense>
        <WorkbenchRunLoader runId={runId} />
      </Suspense>
    </AppShell>
  );
}

async function WorkbenchRunLoader({ runId }: { runId: string }) {
  const preloadedRun = await preloadAuthQuery(api.workbenchRuns.get, { runId });
  return <WorkbenchRun preloadedRun={preloadedRun} runId={runId} />;
}
