import { api } from "@workspace/backend/convex/_generated/api";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import {
  EXECUTION_HARNESS_PROVIDERS,
  resolveExecutionHarnessIdentity,
} from "@workspace/triage-agent";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import {
  HarnessSettings,
  HarnessSettingsSkeleton,
} from "@/components/harness-settings";
import { preloadAuthQuery } from "@/lib/auth-server";

const HarnessSettingsLoader = async () => {
  const preloadedHarnesses = await preloadAuthQuery(
    api.harnessSettings.list,
    {}
  );

  const models: Record<ExecutionHarnessProvider, string | undefined> = {
    "claude-code": undefined,
    codex: undefined,
  };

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
};

const HarnessSettingsPage = () => (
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

export default HarnessSettingsPage;
