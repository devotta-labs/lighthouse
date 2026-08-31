import { api } from "@workspace/backend/convex/_generated/api";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import {
  DatabaseSettings,
  DatabaseSettingsSkeleton,
} from "@/components/database-settings";
import { preloadAuthQuery } from "@/lib/auth-server";

export default function SettingsPage() {
  return (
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
}

async function DatabaseSettingsLoader() {
  const preloadedDatabases = await preloadAuthQuery(api.databases.list, {});
  return <DatabaseSettings preloadedDatabases={preloadedDatabases} />;
}
