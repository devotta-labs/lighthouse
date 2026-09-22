import { v } from "convex/values";

import { mutation, query } from "./_generated/server";
import { requireAuthenticatedUser } from "./authHelpers";

export const status = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();

    if (!identity) {
      return null;
    }

    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    return { completed: profile?.onboardingCompletedAt !== undefined };
  },
  returns: v.union(v.null(), v.object({ completed: v.boolean() })),
});

export const complete = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await requireAuthenticatedUser(ctx);

    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_tokenIdentifier", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier)
      )
      .unique();

    if (profile) {
      if (profile.onboardingCompletedAt === undefined) {
        await ctx.db.patch(profile._id, { onboardingCompletedAt: Date.now() });
      }

      return null;
    }

    await ctx.db.insert("userProfiles", {
      onboardingCompletedAt: Date.now(),
      tokenIdentifier: identity.tokenIdentifier,
    });

    return null;
  },
  returns: v.null(),
});
