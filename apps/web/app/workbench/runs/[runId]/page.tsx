import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { WorkbenchRun } from "@/components/workbench-run";
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

const WorkbenchRunLoader = async ({ runId }: { runId: string }) => {
  await Promise.all([
    prefetch(trpc.workbenchRuns.get.queryOptions({ runId })),
    prefetch(trpc.workbenchRuns.artifactsForRun.queryOptions({ runId })),
  ]);

  return (
    <HydrateClient>
      <WorkbenchRun runId={runId} />
    </HydrateClient>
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
