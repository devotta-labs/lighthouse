import { api } from "@workspace/backend/convex/_generated/api";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { WorkbenchLanding } from "@/components/workbench-landing";
import { preloadAuthQuery } from "@/lib/auth-server";
import { getAllHarnessAvailability } from "@/lib/triage/harness-availability";

const WorkbenchLandingLoader = async () => {
  const [preloadedRuns, preloadedDatabases, harnessAvailability] =
    await Promise.all([
      preloadAuthQuery(api.workbenchRuns.list, {}),
      preloadAuthQuery(api.databases.list, {}),
      getAllHarnessAvailability(),
    ]);

  return (
    <WorkbenchLanding
      harnessAvailability={harnessAvailability}
      preloadedDatabases={preloadedDatabases}
      preloadedRuns={preloadedRuns}
    />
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
