import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import type { ConvexHttpClient } from "convex/browser"

export type CodexCredentialLease = {
  credentialId: Id<"codexCredentials">
  authJson: string
}

export function createCodexCredentialPool(
  client: ConvexHttpClient,
  secret: string
) {
  return {
    acquire: async (
      runId: Id<"triageRuns">
    ): Promise<CodexCredentialLease | null> =>
      await client.mutation(api.codexCredentials.acquire, { secret, runId }),

    saveAndRelease: async (
      runId: Id<"triageRuns">,
      lease: CodexCredentialLease,
      authJson: string
    ): Promise<void> => {
      await client.mutation(api.codexCredentials.saveAndRelease, {
        secret,
        runId,
        credentialId: lease.credentialId,
        authJson,
      })
    },

    release: async (
      runId: Id<"triageRuns">,
      lease: CodexCredentialLease
    ): Promise<void> => {
      await client.mutation(api.codexCredentials.release, {
        secret,
        runId,
        credentialId: lease.credentialId,
      })
    },
  }
}
