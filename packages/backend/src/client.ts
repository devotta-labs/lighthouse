import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";

export interface CodexCredentialLease {
  authJson: string;
  credentialId: Id<"codexCredentials">;
}

export type CredentialLeaseRunId = Id<"triageRuns"> | Id<"workbenchRuns">;

export function createCodexCredentialPool(
  client: ConvexHttpClient,
  secret: string
) {
  return {
    acquire: async (
      runId: CredentialLeaseRunId
    ): Promise<CodexCredentialLease | null> =>
      await client.mutation(api.codexCredentials.acquire, { runId, secret }),

    checkpoint: async (
      runId: CredentialLeaseRunId,
      authJson: string,
      release: boolean
    ): Promise<boolean> =>
      await client.mutation(api.codexCredentials.checkpoint, {
        authJson,
        release,
        runId,
        secret,
      }),

    release: async (
      runId: CredentialLeaseRunId,
      lease: CodexCredentialLease
    ): Promise<void> => {
      await client.mutation(api.codexCredentials.release, {
        credentialId: lease.credentialId,
        runId,
        secret,
      });
    },

    releaseRun: async (runId: CredentialLeaseRunId): Promise<void> => {
      await client.mutation(api.codexCredentials.releaseRun, {
        runId,
        secret,
      });
    },

    saveAndRelease: async (
      runId: CredentialLeaseRunId,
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
      runId: CredentialLeaseRunId,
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

export type CodexCredentialPool = ReturnType<typeof createCodexCredentialPool>;

export function createConvexClient(url: string, authToken?: string) {
  const client = new ConvexHttpClient(url);
  if (authToken) {
    client.setAuth(authToken);
  }
  return client;
}
