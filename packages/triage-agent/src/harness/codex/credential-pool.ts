import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { ConvexHttpClient } from "convex/browser";

export interface CodexCredentialLease {
  authJson: string;
  credentialId: Id<"codexCredentials">;
}

export function createCodexCredentialPool(
  client: ConvexHttpClient,
  secret: string
) {
  return {
    acquire: async (
      runId: Id<"triageRuns">
    ): Promise<CodexCredentialLease | null> =>
      await client.mutation(api.codexCredentials.acquire, { runId, secret }),

    release: async (
      runId: Id<"triageRuns">,
      lease: CodexCredentialLease
    ): Promise<void> => {
      await client.mutation(api.codexCredentials.release, {
        credentialId: lease.credentialId,
        runId,
        secret,
      });
    },

    saveAndRelease: async (
      runId: Id<"triageRuns">,
      lease: CodexCredentialLease,
      authJson: string
    ): Promise<void> => {
      await client.mutation(api.codexCredentials.saveAndRelease, {
        authJson,
        credentialId: lease.credentialId,
        runId,
        secret,
      });
    },

    save: async (
      runId: Id<"triageRuns">,
      lease: CodexCredentialLease,
      authJson: string
    ): Promise<void> => {
      await client.mutation(api.codexCredentials.save, {
        authJson,
        credentialId: lease.credentialId,
        runId,
        secret,
      });
    },
  };
}
