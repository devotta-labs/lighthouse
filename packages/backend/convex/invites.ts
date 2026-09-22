import { v } from "convex/values";

import { components, internal } from "./_generated/api";
import { action, internalMutation, mutation, query } from "./_generated/server";
import { createSeedAuth } from "./auth";
import { requireRole } from "./authHelpers";

export const INVITE_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const createToken = (): string => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCodePoint(byte);
  }

  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/[=]+$/u, "");
};

export const create = mutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const email = args.email.trim().toLowerCase();

    if (!EMAIL_PATTERN.test(email)) {
      throw new Error("Enter a valid email address");
    }

    const existingUsers = await ctx.runQuery(
      components.betterAuth.adapter.findMany,
      {
        model: "user",
        paginationOpts: { cursor: null, numItems: 1 },
        where: [{ field: "email", value: email }],
      }
    );

    if (existingUsers.page.length > 0) {
      throw new Error("A user with this email already exists");
    }

    const pendingInvites = await ctx.db
      .query("invites")
      .withIndex("by_email", (index) => index.eq("email", email))
      .collect();

    for (const invite of pendingInvites) {
      if (invite.consumedAt === undefined) {
        await ctx.db.delete(invite._id);
      }
    }

    const token = createToken();
    await ctx.db.insert("invites", {
      email,
      expiresAt: Date.now() + INVITE_EXPIRY_MS,
      token,
    });

    return token;
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");

    const invites = await ctx.db
      .query("invites")
      .withIndex("by_consumedAt", (index) => index.eq("consumedAt", undefined))
      .collect();

    return invites.map((invite) => ({
      email: invite.email,
      expiresAt: invite.expiresAt,
      inviteId: invite._id,
      token: invite.token,
    }));
  },
});

export const revoke = mutation({
  args: { inviteId: v.id("invites") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    await ctx.db.delete(args.inviteId);
  },
});

export const status = query({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const invite = await ctx.db
      .query("invites")
      .withIndex("by_token", (index) => index.eq("token", args.token))
      .unique();

    if (!invite || invite.expiresAt <= Date.now()) {
      return { state: "expired" as const };
    }

    if (invite.consumedAt !== undefined) {
      return { state: "consumed" as const };
    }

    return {
      email: invite.email,
      expiresAt: invite.expiresAt,
      state: "valid" as const,
    };
  },
});

export const consume = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const invite = await ctx.db
      .query("invites")
      .withIndex("by_token", (index) => index.eq("token", args.token))
      .unique();

    if (!(invite && invite.expiresAt > Date.now())) {
      throw new Error("Invite expired");
    }

    if (invite.consumedAt !== undefined) {
      throw new Error("Invite already used");
    }

    await ctx.db.patch(invite._id, { consumedAt: Date.now() });

    return { email: invite.email };
  },
});

export const unconsume = internalMutation({
  args: { token: v.string() },
  handler: async (ctx, args) => {
    const invite = await ctx.db
      .query("invites")
      .withIndex("by_token", (index) => index.eq("token", args.token))
      .unique();

    if (invite) {
      await ctx.db.patch(invite._id, { consumedAt: undefined });
    }
  },
});

export const redeem = action({
  args: { name: v.string(), password: v.string(), token: v.string() },
  handler: async (ctx, args): Promise<{ email: string }> => {
    const name = args.name.trim();

    if (!(name && args.password.length >= 8)) {
      throw new Error("Invalid account details");
    }

    const { email } = await ctx.runMutation(internal.invites.consume, {
      token: args.token,
    });

    try {
      const response = await createSeedAuth(ctx).api.signUpEmail({
        asResponse: true,
        body: {
          email,
          name,
          password: args.password,
        },
      });

      if (!response.ok) {
        throw new Error(`Could not create account: ${response.status}`);
      }

      return { email };
    } catch (error) {
      await ctx.runMutation(internal.invites.unconsume, { token: args.token });
      throw error;
    }
  },
});
