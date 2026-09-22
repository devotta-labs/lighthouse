import { ConvexError, v } from "convex/values";

import type { Doc } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { requireAuthenticatedUser, requireRole } from "./authHelpers";
import { executionHarnessProvider } from "./schema";

const PROVIDERS = ["claude-code", "codex"] as const;

export const harnessDisabledError = async (
  ctx: Pick<MutationCtx, "db">,
  provider: Doc<"harnessSettings">["provider"]
): Promise<string | null> => {
  const settings = await ctx.db
    .query("harnessSettings")
    .withIndex("by_provider", (q) => q.eq("provider", provider))
    .unique();

  if (!settings?.disabled) {
    return null;
  }

  return settings.reason?.trim() || `The ${provider} harness is disabled.`;
};

export const requireHarnessEnabled = async (
  ctx: Pick<MutationCtx, "db">,
  provider: Doc<"harnessSettings">["provider"]
): Promise<void> => {
  const error = await harnessDisabledError(ctx, provider);

  if (error) {
    throw new ConvexError({
      code: "harness_disabled",
      message: error,
    });
  }
};

// Unauthenticated read for the server-side availability gate, which runs
// without a user session. Only exposes whether a provider is disabled.
export const get = query({
  args: { provider: executionHarnessProvider },
  handler: async (ctx, args) => {
    const settings = await ctx.db
      .query("harnessSettings")
      .withIndex("by_provider", (q) => q.eq("provider", args.provider))
      .unique();

    if (!settings?.disabled) {
      return null;
    }

    return {
      disabled: settings.disabled,
      reason: settings.reason?.trim() || undefined,
    };
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx);

    const [settings, credentials] = await Promise.all([
      ctx.db.query("harnessSettings").take(PROVIDERS.length),
      ctx.db.query("codexCredentials").take(100),
    ]);

    return PROVIDERS.map((provider) => {
      const setting = settings.find((row) => row.provider === provider);

      return {
        disabled: setting?.disabled ?? false,
        provider,
        reason: setting?.reason,
        slots:
          provider === "codex"
            ? credentials.map((credential) => ({
                leased: credential.leasedByRunId !== undefined,
                name: credential.name,
                updatedAt: credential.updatedAt,
              }))
            : [],
        updatedAt: setting?.updatedAt,
        updatedByName: setting?.updatedByName,
      };
    });
  },
});

export const setDisabled = mutation({
  args: {
    disabled: v.boolean(),
    provider: executionHarnessProvider,
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "admin");

    const existing = await ctx.db
      .query("harnessSettings")
      .withIndex("by_provider", (q) => q.eq("provider", args.provider))
      .unique();

    const reason = args.reason?.trim() || undefined;

    const patch = {
      disabled: args.disabled,
      reason: args.disabled ? reason : undefined,
      updatedAt: Date.now(),
      updatedByName: user.name,
      updatedByUserId: user._id,
    };

    if (existing) {
      await ctx.db.patch(existing._id, patch);

      return existing._id;
    }

    return await ctx.db.insert("harnessSettings", {
      provider: args.provider,
      ...patch,
    });
  },
});
