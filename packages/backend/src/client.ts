import type { createCaller } from "./trpc/root";

export interface CodexCredentialLease {
  authJson: string;
  credentialId: string;
}

export type CredentialLeaseRunId = string;

type CodexCredentialProcedures = ReturnType<
  typeof createCaller
>["codexCredentials"];

export interface CodexCredentialCaller {
  codexCredentials: Pick<
    CodexCredentialProcedures,
    | "acquire"
    | "checkpoint"
    | "release"
    | "releaseRun"
    | "save"
    | "saveAndRelease"
  >;
}

export const createCodexCredentialPool = (
  caller: CodexCredentialCaller,
  secret: string
) => ({
  acquire: async (
    runId: CredentialLeaseRunId
  ): Promise<CodexCredentialLease | null> =>
    await caller.codexCredentials.acquire({ runId, secret }),

  checkpoint: async (
    runId: CredentialLeaseRunId,
    authJson: string,
    release: boolean
  ): Promise<boolean> =>
    await caller.codexCredentials.checkpoint({
      authJson,
      release,
      runId,
      secret,
    }),

  release: async (
    runId: CredentialLeaseRunId,
    lease: CodexCredentialLease
  ): Promise<void> => {
    await caller.codexCredentials.release({
      credentialId: lease.credentialId,
      runId,
      secret,
    });
  },

  releaseRun: async (runId: CredentialLeaseRunId): Promise<void> => {
    await caller.codexCredentials.releaseRun({ runId, secret });
  },

  save: async (
    runId: CredentialLeaseRunId,
    lease: CodexCredentialLease,
    authJson: string
  ): Promise<void> => {
    await caller.codexCredentials.save({
      authJson,
      credentialId: lease.credentialId,
      runId,
      secret,
    });
  },

  saveAndRelease: async (
    runId: CredentialLeaseRunId,
    lease: CodexCredentialLease,
    authJson: string
  ): Promise<void> => {
    await caller.codexCredentials.saveAndRelease({
      authJson,
      credentialId: lease.credentialId,
      runId,
      secret,
    });
  },
});

export type CodexCredentialPool = ReturnType<typeof createCodexCredentialPool>;
