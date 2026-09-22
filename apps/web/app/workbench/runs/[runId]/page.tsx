import { api } from "@workspace/backend/convex/_generated/api";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { WorkbenchRun } from "@/components/workbench-run";
import { preloadAuthQuery } from "@/lib/auth-server";

const WorkbenchRunLoader = async ({ runId }: { runId: string }) => {
  const [preloadedRun, preloadedArtifacts] = await Promise.all([
    preloadAuthQuery(api.workbenchRuns.get, { runId }),
    preloadAuthQuery(api.workbenchRuns.artifactsForRun, { runId }),
  ]);

  return (
    <WorkbenchRun
      preloadedArtifacts={preloadedArtifacts}
      preloadedRun={preloadedRun}
      runId={runId}
    />
  );
};

const WorkbenchRunPage = async ({
  params,
}: {
  params: Promise<{ runId: string }>;
}) => {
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
};

export default WorkbenchRunPage;
