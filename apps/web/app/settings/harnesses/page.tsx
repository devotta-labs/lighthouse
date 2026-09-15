import { api } from "@workspace/backend/convex/_generated/api";
import {
  EXECUTION_HARNESS_PROVIDERS,
  type ExecutionHarnessProvider,
  resolveExecutionHarnessIdentity,
} from "@workspace/triage-agent";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import {
  HarnessSettings,
  HarnessSettingsSkeleton,
} from "@/components/harness-settings";
import { preloadAuthQuery } from "@/lib/auth-server";

export default function HarnessSettingsPage() {
  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { label: "Settings" },
      ]}
    >
      <Suspense fallback={<HarnessSettingsSkeleton />}>
        <HarnessSettingsLoader />
      </Suspense>
    </AppShell>
  );
}

async function HarnessSettingsLoader() {
  const preloadedHarnesses = await preloadAuthQuery(
    api.harnessSettings.list,
    {}
  );
  const models = {} as Record<ExecutionHarnessProvider, string | undefined>;
  for (const provider of EXECUTION_HARNESS_PROVIDERS) {
    try {
      models[provider] = resolveExecutionHarnessIdentity(provider).model;
    } catch {
      models[provider] = undefined;
    }
  }
  return (
    <HarnessSettings models={models} preloadedHarnesses={preloadedHarnesses} />
  );
}
