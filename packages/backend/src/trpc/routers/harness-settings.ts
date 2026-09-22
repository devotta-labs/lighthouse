import { eq } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "../../db/client";
import { codexCredentials, harnessSettings } from "../../db/schema";
import { AppError, HARNESS_DISABLED } from "../../errors";
import type { ExecutionHarnessProvider } from "../../schemas";
import {
  EXECUTION_HARNESS_PROVIDERS,
  executionHarnessProviderSchema,
} from "../../schemas";
import {
  adminMutationProcedure,
  authedProcedure,
  publicProcedure,
  router,
} from "../init";

const settingFor = async (db: Db, provider: ExecutionHarnessProvider) => {
  const [settings] = await db
    .select()
    .from(harnessSettings)
    .where(eq(harnessSettings.provider, provider))
    .limit(1);

  return settings ?? null;
};

export const harnessDisabledError = async (
  db: Db,
  provider: ExecutionHarnessProvider
): Promise<string | null> => {
  const settings = await settingFor(db, provider);

  if (!settings?.disabled) {
    return null;
  }

  return settings.reason?.trim() || `The ${provider} harness is disabled.`;
};

export const requireHarnessEnabled = async (
  db: Db,
  provider: ExecutionHarnessProvider
): Promise<void> => {
  const error = await harnessDisabledError(db, provider);

  if (error) {
    throw new AppError(HARNESS_DISABLED, error);
  }
};

export const harnessSettingsRouter = router({
  get: publicProcedure
    .input(z.object({ provider: executionHarnessProviderSchema }))
    .query(async ({ ctx, input }) => {
      const settings = await settingFor(ctx.db, input.provider);

      if (!settings?.disabled) {
        return null;
      }

      return {
        disabled: settings.disabled,
        reason: settings.reason?.trim() || undefined,
      };
    }),

  list: authedProcedure.query(async ({ ctx }) => {
    const [settings, credentials] = await Promise.all([
      ctx.db.select().from(harnessSettings),
      ctx.db.select().from(codexCredentials).limit(100),
    ]);

    return EXECUTION_HARNESS_PROVIDERS.map((provider) => {
      const setting = settings.find((row) => row.provider === provider);

      return {
        disabled: setting?.disabled ?? false,
        provider,
        reason: setting?.reason ?? undefined,
        slots:
          provider === "codex"
            ? credentials.map((credential) => ({
                leased: credential.leasedByRunId !== null,
                name: credential.name,
                updatedAt: credential.updatedAt,
              }))
            : [],
        updatedAt: setting?.updatedAt,
        updatedByName: setting?.updatedByName ?? undefined,
      };
    });
  }),

  setDisabled: adminMutationProcedure
    .input(
      z.object({
        disabled: z.boolean(),
        provider: executionHarnessProviderSchema,
        reason: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const reason = input.reason?.trim() || null;

      const patch = {
        disabled: input.disabled,
        reason: input.disabled ? reason : null,
        updatedAt: Date.now(),
        updatedByName: ctx.user.name,
        updatedByUserId: ctx.user.id,
      };

      const [row] = await ctx.db
        .insert(harnessSettings)
        .values({ provider: input.provider, ...patch })
        .onConflictDoUpdate({ set: patch, target: harnessSettings.provider })
        .returning({ id: harnessSettings.id });

      return row?.id ?? null;
    }),
});
