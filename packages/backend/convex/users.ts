import { v } from "convex/values";

import type { AuthUser } from "../src/auth-user";
import { authUserSchema } from "../src/auth-user";
import { components } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { authComponent } from "./auth";
import { requireRole } from "./authHelpers";

const role = v.union(v.literal("admin"), v.literal("user"));

const PAGE_SIZE = 200;

const listAuthUsers = async (ctx: Parameters<typeof requireRole>[0]) => {
  const result = await ctx.runQuery(components.betterAuth.adapter.findMany, {
    model: "user",
    paginationOpts: { cursor: null, numItems: PAGE_SIZE },
  });

  return authUserSchema.array().parse(result.page);
};

const toMember = (user: AuthUser) => ({
  createdAt: user.createdAt,
  email: user.email,
  id: user._id,
  name: user.name,
  role: user.role === "admin" ? ("admin" as const) : ("user" as const),
});

export const myRole = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);

    return user ? toMember(user).role : null;
  },
});

export const currentUser = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const identity = await ctx.auth.getUserIdentity();

    if (!(user && identity)) {
      return null;
    }

    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    return {
      email: user.email,
      id: user._id,
      name: user.name,
      onboardingCompleted: profile?.onboardingCompletedAt !== undefined,
      role: toMember(user).role,
    };
  },
  returns: v.union(
    v.null(),
    v.object({
      email: v.string(),
      id: v.string(),
      name: v.string(),
      onboardingCompleted: v.boolean(),
      role,
    })
  ),
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const users = await listAuthUsers(ctx);

    return users.map(toMember);
  },
});

export const people = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");

    const [users, inviteRows] = await Promise.all([
      listAuthUsers(ctx),
      ctx.db
        .query("invites")
        .withIndex("by_consumedAt", (index) =>
          index.eq("consumedAt", undefined)
        )
        .collect(),
    ]);

    return {
      invites: inviteRows.map((invite) => ({
        email: invite.email,
        expiresAt: invite.expiresAt,
        inviteId: invite._id,
        token: invite.token,
      })),
      members: users.map(toMember),
    };
  },
});

export const setRole = mutation({
  args: { role, userId: v.string() },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const users = await listAuthUsers(ctx);
    const target = users.find((user) => user._id === args.userId);

    if (!target) {
      throw new Error("User not found");
    }

    if (target.role === "admin" && args.role === "user") {
      const adminCount = users.filter((user) => user.role === "admin").length;

      if (adminCount === 1) {
        throw new Error("The only admin cannot be demoted");
      }
    }

    await ctx.runMutation(components.betterAuth.adapter.updateOne, {
      input: {
        model: "user",
        update: { role: args.role },
        where: [{ field: "_id", value: args.userId }],
      },
    });
  },
});

export const promoteToAdmin = internalMutation({
  args: { email: v.string() },
  handler: async (ctx, args) => {
    const users = await ctx.runQuery(components.betterAuth.adapter.findMany, {
      model: "user",
      paginationOpts: { cursor: null, numItems: PAGE_SIZE },
      where: [
        {
          field: "email",
          value: args.email.trim().toLowerCase(),
        },
      ],
    });

    const [user] = authUserSchema.array().parse(users.page);

    if (!user) {
      throw new Error("User not found");
    }

    await ctx.runMutation(components.betterAuth.adapter.updateOne, {
      input: {
        model: "user",
        update: { role: "admin" },
        where: [{ field: "_id", value: user._id }],
      },
    });
  },
});
