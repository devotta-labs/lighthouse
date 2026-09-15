import { convexClient } from "@/lib/convex";
import "server-only";

import { api } from "@workspace/backend/convex/_generated/api";
import {
  ExecutionHarnessConfigurationError,
  type ExecutionHarnessProvider,
  resolveExecutionHarnessConfig,
} from "@workspace/triage-agent";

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

  // Codex is temporarily disabled. Set LIGHTHOUSE_CODEX_ENABLED=1 to re-enable.
  if (process.env.LIGHTHOUSE_CODEX_ENABLED !== "1") {
    return { available: false, error: "Codex is temporarily disabled." };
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
}
