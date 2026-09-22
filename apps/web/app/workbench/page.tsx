import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { WorkbenchLanding } from "@/components/workbench-landing";
import { getAllHarnessAvailability } from "@/lib/triage/harness-availability";
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

const WorkbenchLandingLoader = async () => {
  const [harnessAvailability] = await Promise.all([
    getAllHarnessAvailability(),
    prefetch(trpc.workbenchRuns.list.queryOptions()),
    prefetch(trpc.databases.list.queryOptions()),
  ]);

  return (
    <HydrateClient>
      <WorkbenchLanding harnessAvailability={harnessAvailability} />
    </HydrateClient>
  );
};

const WorkbenchPage = () => (
  <AppShell
    breadcrumbs={[
      { href: "/triage", label: "Lighthouse" },
      { label: "Workbench" },
    ]}
    flush
  >
    <Suspense>
      <WorkbenchLandingLoader />
    </Suspense>
  </AppShell>
);

export default WorkbenchPage;
