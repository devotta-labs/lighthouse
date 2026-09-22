import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import {
  DatabaseSettings,
  DatabaseSettingsSkeleton,
} from "@/components/database-settings";
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

const DatabaseSettingsLoader = async () => {
  await prefetch(trpc.databases.list.queryOptions());

  return (
    <HydrateClient>
      <DatabaseSettings />
    </HydrateClient>
  );
};

const SettingsPage = () => (
  <AppShell
    breadcrumbs={[
      { href: "/triage", label: "Lighthouse" },
      { label: "Settings" },
    ]}
  >
    <Suspense fallback={<DatabaseSettingsSkeleton />}>
      <DatabaseSettingsLoader />
    </Suspense>
  </AppShell>
);

export default SettingsPage;
