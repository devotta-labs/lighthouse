import { randomBytes } from "node:crypto";

import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { createSeedAuth } from "../../auth";
import type { Db } from "../../db/client";
import { withTransaction } from "../../db/client";
import { invites, user } from "../../db/schema";
import {
  adminMutationProcedure,
  adminProcedure,
  publicProcedure,
  router,
} from "../init";

export const INVITE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

const TOKEN_BYTES = 32;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const createToken = (): string =>
  randomBytes(TOKEN_BYTES).toString("base64url");

const inviteByToken = async (db: Db, token: string) => {
  const [invite] = await db
    .select()
    .from(invites)
    .where(eq(invites.token, token))
    .limit(1);

  return invite ?? null;
};

export const consumeInvite = async (
  db: Db,
  token: string
): Promise<{ email: string }> => {
  const invite = await inviteByToken(db, token);

  if (!(invite && invite.expiresAt > Date.now())) {
    throw new Error("Invite expired");
  }

  if (invite.consumedAt !== null) {
    throw new Error("Invite already used");
  }

  await db
    .update(invites)
    .set({ consumedAt: Date.now() })
    .where(eq(invites.id, invite.id));

  return { email: invite.email };
};

export const unconsumeInvite = async (db: Db, token: string) => {
  await db
    .update(invites)
    .set({ consumedAt: null })
    .where(eq(invites.token, token));
};

export const invitesRouter = router({
  create: adminMutationProcedure
    .input(z.object({ email: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const email = input.email.trim().toLowerCase();

      if (!EMAIL_PATTERN.test(email)) {
        throw new Error("Enter a valid email address");
      }

      const [existingUser] = await ctx.db
        .select({ id: user.id })
        .from(user)
        .where(eq(user.email, email))
        .limit(1);

      if (existingUser) {
        throw new Error("A user with this email already exists");
      }

      await ctx.db
        .delete(invites)
        .where(and(eq(invites.email, email), isNull(invites.consumedAt)));

      const token = createToken();

      await ctx.db.insert(invites).values({
        email,
        expiresAt: Date.now() + INVITE_EXPIRY_MS,
        token,
      });

      return token;
    }),

  list: adminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select()
      .from(invites)
      .where(isNull(invites.consumedAt));

    return rows.map((invite) => ({
      email: invite.email,
      expiresAt: invite.expiresAt,
      inviteId: invite.id,
      token: invite.token,
    }));
  }),

  redeem: publicProcedure
    .input(
      z.object({ name: z.string(), password: z.string(), token: z.string() })
    )
    .mutation(async ({ ctx, input }): Promise<{ email: string }> => {
      const name = input.name.trim();

      if (!(name && input.password.length >= 8)) {
        throw new Error("Invalid account details");
      }

      const { email } = await withTransaction(
        ctx.db,
        async (tx) => await consumeInvite(tx, input.token)
      );

      try {
        const response = await createSeedAuth(ctx.db).api.signUpEmail({
          asResponse: true,
          body: { email, name, password: input.password },
        });

        if (!response.ok) {
          throw new Error(`Could not create account: ${response.status}`);
        }

        return { email };
      } catch (error) {
        await withTransaction(
          ctx.db,
          async (tx) => await unconsumeInvite(tx, input.token)
        );
        throw error;
      }
    }),

  revoke: adminMutationProcedure
    .input(z.object({ inviteId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.delete(invites).where(eq(invites.id, input.inviteId));

      return null;
    }),

  status: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ ctx, input }) => {
      const invite = await inviteByToken(ctx.db, input.token);

      if (!invite || invite.expiresAt <= Date.now()) {
        return { state: "expired" as const };
      }

      if (invite.consumedAt !== null) {
        return { state: "consumed" as const };
      }

      return {
        email: invite.email,
        expiresAt: invite.expiresAt,
        state: "valid" as const,
      };
    }),
});
