import { asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "../../db/client";
import type { AuthUser } from "../../db/schema";
import { invites, user, userProfiles } from "../../db/schema";
import {
  adminMutationProcedure,
  adminProcedure,
  publicProcedure,
  router,
} from "../init";

const roleSchema = z.enum(["admin", "user"]);

const toMember = (
  row: Pick<AuthUser, "createdAt" | "email" | "id" | "name" | "role">
) => ({
  createdAt: row.createdAt.getTime(),
  email: row.email,
  id: row.id,
  name: row.name,
  role: row.role === "admin" ? ("admin" as const) : ("user" as const),
});

export const usersRouter = router({
  currentUser: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.user) {
      return null;
    }

    const [profile] = await ctx.db
      .select({ onboardingCompletedAt: userProfiles.onboardingCompletedAt })
      .from(userProfiles)
      .where(eq(userProfiles.userId, ctx.user.id))
      .limit(1);

    return {
      email: ctx.user.email,
      id: ctx.user.id,
      name: ctx.user.name,
      onboardingCompleted: (profile?.onboardingCompletedAt ?? null) !== null,
      role: ctx.user.role === "admin" ? ("admin" as const) : ("user" as const),
    };
  }),

  list: adminProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db.select().from(user).orderBy(asc(user.createdAt));

    return rows.map(toMember);
  }),

  myRole: publicProcedure.query(({ ctx }) => {
    if (!ctx.user) {
      return null;
    }

    return ctx.user.role === "admin" ? ("admin" as const) : ("user" as const);
  }),

  people: adminProcedure.query(async ({ ctx }) => {
    const [users, inviteRows] = await Promise.all([
      ctx.db.select().from(user).orderBy(asc(user.createdAt)),
      ctx.db.select().from(invites).where(isNull(invites.consumedAt)),
    ]);

    return {
      invites: inviteRows.map((invite) => ({
        email: invite.email,
        expiresAt: invite.expiresAt,
        inviteId: invite.id,
        token: invite.token,
      })),
      members: users.map(toMember),
    };
  }),

  setRole: adminMutationProcedure
    .input(z.object({ role: roleSchema, userId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const users = await ctx.db.select().from(user);
      const target = users.find((row) => row.id === input.userId);

      if (!target) {
        throw new Error("User not found");
      }

      if (target.role === "admin" && input.role === "user") {
        const adminCount = users.filter((row) => row.role === "admin").length;

        if (adminCount === 1) {
          throw new Error("The only admin cannot be demoted");
        }
      }

      await ctx.db
        .update(user)
        .set({ role: input.role })
        .where(eq(user.id, input.userId));

      return null;
    }),
});

export const promoteToAdmin = async (db: Db, email: string) => {
  const [row] = await db
    .update(user)
    .set({ role: "admin" })
    .where(eq(user.email, email.trim().toLowerCase()))
    .returning({ id: user.id });

  if (!row) {
    throw new Error("User not found");
  }
};
