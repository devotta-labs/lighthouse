import { eq, inArray } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "../../db/client";
import type { CodexCredential } from "../../db/schema";
import { codexCredentials, triageRuns, workbenchRuns } from "../../db/schema";
import { publicMutationProcedure, publicProcedure, router } from "../init";

const runIdSchema = z.uuid();

const authorize = (secret: string): void => {
  const expected = process.env.CODEX_CREDENTIAL_POOL_SECRET;

  if (!expected) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured");
  }

  if (secret !== expected) {
    throw new Error("Invalid credential pool secret");
  }
};

const credentialById = async (db: Db, credentialId: string) => {
  const [credential] = await db
    .select()
    .from(codexCredentials)
    .where(eq(codexCredentials.id, credentialId))
    .limit(1);

  return credential ?? null;
};

const credentialLeasedBy = async (db: Db, runId: string) => {
  const [credential] = await db
    .select()
    .from(codexCredentials)
    .where(eq(codexCredentials.leasedByRunId, runId))
    .limit(1);

  return credential ?? null;
};

const reclaimableLeaseRunIds = async (
  db: Db,
  leasedRunIds: readonly string[]
): Promise<Set<string>> => {
  if (leasedRunIds.length === 0) {
    return new Set();
  }

  const runIds = [...leasedRunIds];

  const [triageLeaseholders, workbenchLeaseholders] = await Promise.all([
    db
      .select({ id: triageRuns.id, status: triageRuns.status })
      .from(triageRuns)
      .where(inArray(triageRuns.id, runIds)),
    db
      .select({
        cleanupKind: workbenchRuns.cleanupKind,
        id: workbenchRuns.id,
        status: workbenchRuns.status,
      })
      .from(workbenchRuns)
      .where(inArray(workbenchRuns.id, runIds)),
  ]);

  const triageById = new Map(triageLeaseholders.map((run) => [run.id, run]));

  const workbenchById = new Map(
    workbenchLeaseholders.map((run) => [run.id, run])
  );

  return new Set(
    runIds.filter((runId) => {
      const triageRun = triageById.get(runId);

      if (triageRun) {
        return triageRun.status === "failed";
      }

      const workbenchRun = workbenchById.get(runId);

      if (!workbenchRun) {
        return true;
      }

      return (
        (workbenchRun.status === "failed" || workbenchRun.status === "ended") &&
        workbenchRun.cleanupKind === null
      );
    })
  );
};

const leaseView = (credential: CodexCredential) => ({
  authJson: credential.authJson,
  credentialId: credential.id,
});

export const putCodexCredential = async (
  db: Db,
  { authJson, name, secret }: { authJson: string; name: string; secret: string }
): Promise<string> => {
  authorize(secret);

  const [existing] = await db
    .select()
    .from(codexCredentials)
    .where(eq(codexCredentials.name, name))
    .limit(1);

  if (existing) {
    if (existing.leasedByRunId) {
      throw new Error(`Credential ${name} is currently leased`);
    }

    await db
      .update(codexCredentials)
      .set({ authJson, updatedAt: Date.now() })
      .where(eq(codexCredentials.id, existing.id));

    return existing.id;
  }

  const [created] = await db
    .insert(codexCredentials)
    .values({ authJson, name, updatedAt: Date.now() })
    .returning({ id: codexCredentials.id });

  if (!created) {
    throw new Error(`Could not store credential ${name}`);
  }

  return created.id;
};

const requireLeasedTo = async (db: Db, credentialId: string, runId: string) => {
  const credential = await credentialById(db, credentialId);

  if (credential?.leasedByRunId !== runId) {
    throw new Error("Credential is not leased to this run");
  }
};

export const codexCredentialsRouter = router({
  acquire: publicMutationProcedure
    .input(z.object({ runId: runIdSchema, secret: z.string() }))
    .mutation(async ({ ctx, input }) => {
      authorize(input.secret);

      const current = await credentialLeasedBy(ctx.db, input.runId);

      if (current) {
        return leaseView(current);
      }

      const credentials = await ctx.db
        .select()
        .from(codexCredentials)
        .orderBy(codexCredentials.createdAt, codexCredentials.id);

      let available = credentials.find(
        (credential) => credential.leasedByRunId === null
      );

      if (!available) {
        const reclaimable = await reclaimableLeaseRunIds(
          ctx.db,
          credentials.flatMap((credential) =>
            credential.leasedByRunId === null ? [] : [credential.leasedByRunId]
          )
        );

        available = credentials.find(
          (credential) =>
            credential.leasedByRunId !== null &&
            reclaimable.has(credential.leasedByRunId)
        );
      }

      if (!available) {
        return null;
      }

      await ctx.db
        .update(codexCredentials)
        .set({ leasedByRunId: input.runId })
        .where(eq(codexCredentials.id, available.id));

      return leaseView(available);
    }),

  checkpoint: publicMutationProcedure
    .input(
      z.object({
        authJson: z.string(),
        release: z.boolean(),
        runId: runIdSchema,
        secret: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      authorize(input.secret);

      const credential = await credentialLeasedBy(ctx.db, input.runId);

      if (!credential) {
        return false;
      }

      await ctx.db
        .update(codexCredentials)
        .set({
          authJson: input.authJson,
          leasedByRunId: input.release ? null : input.runId,
          updatedAt: Date.now(),
        })
        .where(eq(codexCredentials.id, credential.id));

      return true;
    }),

  isConfigured: publicProcedure
    .input(z.object({ secret: z.string() }))
    .query(async ({ ctx, input }) => {
      authorize(input.secret);

      const credentials = await ctx.db
        .select({ id: codexCredentials.id })
        .from(codexCredentials)
        .limit(1);

      return credentials.length > 0;
    }),

  put: publicMutationProcedure
    .input(
      z.object({ authJson: z.string(), name: z.string(), secret: z.string() })
    )
    .mutation(
      async ({ ctx, input }) => await putCodexCredential(ctx.db, input)
    ),

  release: publicMutationProcedure
    .input(
      z.object({
        credentialId: z.uuid(),
        runId: runIdSchema,
        secret: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      authorize(input.secret);

      const credential = await credentialById(ctx.db, input.credentialId);

      if (credential?.leasedByRunId !== input.runId) {
        return null;
      }

      await ctx.db
        .update(codexCredentials)
        .set({ leasedByRunId: null })
        .where(eq(codexCredentials.id, input.credentialId));

      return null;
    }),

  releaseRun: publicMutationProcedure
    .input(z.object({ runId: runIdSchema, secret: z.string() }))
    .mutation(async ({ ctx, input }) => {
      authorize(input.secret);

      await ctx.db
        .update(codexCredentials)
        .set({ leasedByRunId: null })
        .where(eq(codexCredentials.leasedByRunId, input.runId));

      return null;
    }),

  save: publicMutationProcedure
    .input(
      z.object({
        authJson: z.string(),
        credentialId: z.uuid(),
        runId: runIdSchema,
        secret: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      authorize(input.secret);
      await requireLeasedTo(ctx.db, input.credentialId, input.runId);

      await ctx.db
        .update(codexCredentials)
        .set({ authJson: input.authJson, updatedAt: Date.now() })
        .where(eq(codexCredentials.id, input.credentialId));

      return null;
    }),

  saveAndRelease: publicMutationProcedure
    .input(
      z.object({
        authJson: z.string(),
        credentialId: z.uuid(),
        runId: runIdSchema,
        secret: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      authorize(input.secret);
      await requireLeasedTo(ctx.db, input.credentialId, input.runId);

      await ctx.db
        .update(codexCredentials)
        .set({
          authJson: input.authJson,
          leasedByRunId: null,
          updatedAt: Date.now(),
        })
        .where(eq(codexCredentials.id, input.credentialId));

      return null;
    }),
});
