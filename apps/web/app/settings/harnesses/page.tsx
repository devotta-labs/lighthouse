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
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

const HarnessSettingsLoader = async () => {
  await prefetch(trpc.harnessSettings.list.queryOptions());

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
    <HydrateClient>
      <HarnessSettings models={models} />
    </HydrateClient>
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
