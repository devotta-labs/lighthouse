import "server-only";

import { api } from "@workspace/backend/convex/_generated/api";
import {
  ExecutionHarnessConfigurationError,
  type ExecutionHarnessProvider,
  resolveExecutionHarnessConfig,
} from "@workspace/triage-agent";

import { triageConvexClient } from "@/lib/triage/convex";

export type ExecutionHarnessAvailability =
  | { available: true }
  | { available: false; error: string };

export async function getExecutionHarnessAvailability(
  harness: ExecutionHarnessProvider
): Promise<ExecutionHarnessAvailability> {
  try {
    resolveExecutionHarnessConfig(harness);
  } catch (error) {
    if (error instanceof ExecutionHarnessConfigurationError) {
      return { available: false, error: error.message };
    }
    throw error;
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
    const configured = await triageConvexClient().query(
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
}
