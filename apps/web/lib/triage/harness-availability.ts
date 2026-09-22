import { api } from "@workspace/backend/convex/_generated/api";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import {
  EXECUTION_HARNESS_PROVIDERS,
  ExecutionHarnessConfigurationError,
  resolveExecutionHarnessConfig,
} from "@workspace/triage-agent";

import { convexClient } from "@/lib/convex";
import "server-only";

export type ExecutionHarnessAvailability =
  | { available: true }
  | { available: false; error: string };

export const getExecutionHarnessAvailability = async (
  harness: ExecutionHarnessProvider
): Promise<ExecutionHarnessAvailability> => {
  try {
    resolveExecutionHarnessConfig(harness);
  } catch (error) {
    if (error instanceof ExecutionHarnessConfigurationError) {
      return { available: false, error: error.message };
    }

    throw error;
  }

  let setting: { disabled: boolean; reason?: string } | null;

  try {
    setting = await convexClient().query(api.harnessSettings.get, {
      provider: harness,
    });
  } catch (error) {
    return {
      available: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }

  if (setting?.disabled) {
    return {
      available: false,
      error: setting.reason ?? `The ${harness} harness is disabled.`,
    };
  }

  if (harness !== "codex") {
    return { available: true };
  }

  const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;

  if (!secret) {
    return {
      available: false,
      error: "CODEX_CREDENTIAL_POOL_SECRET is not configured on the server.",
    };
  }

  try {
    const configured = await convexClient().query(
      api.codexCredentials.isConfigured,
      { secret }
    );

    return configured
      ? { available: true }
      : { available: false, error: "No Codex credentials are configured." };
  } catch (error) {
    return {
      available: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
};

export const getAllHarnessAvailability = async (): Promise<
  Record<ExecutionHarnessProvider, boolean>
> => {
  const availability: Record<ExecutionHarnessProvider, boolean> = {
    "claude-code": false,
    codex: false,
  };

  await Promise.all(
    EXECUTION_HARNESS_PROVIDERS.map(async (provider) => {
      const status = await getExecutionHarnessAvailability(provider);
      availability[provider] = status.available;
    })
  );

  return availability;
};
