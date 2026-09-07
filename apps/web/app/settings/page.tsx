import { api } from "@workspace/backend/convex/_generated/api";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import {
  DatabaseSettings,
  DatabaseSettingsSkeleton,
} from "@/components/database-settings";
import { preloadAuthQuery } from "@/lib/auth-server";

export const maxDuration = 180;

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
  const [preloadedDatabases, preloadedCodexCredentials, preloadedCodexLogin] =
    await Promise.all([
      preloadAuthQuery(api.databases.list, {}),
      preloadAuthQuery(api.codexCredentials.list, {}),
      preloadAuthQuery(api.codexCredentials.latestLogin, {}),
    ]);
  return (
    <DatabaseSettings
      preloadedCodexCredentials={preloadedCodexCredentials}
      preloadedCodexLogin={preloadedCodexLogin}
      preloadedDatabases={preloadedDatabases}
    />
  );
}
