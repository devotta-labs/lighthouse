import { v } from "convex/values";

import { env, mutation, query } from "./_generated/server";

const runId = v.union(v.id("triageRuns"), v.id("workbenchRuns"));

const authorize = (secret: string): void => {
  if (!env.CODEX_CREDENTIAL_POOL_SECRET) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured in Convex");
  }

  if (secret !== env.CODEX_CREDENTIAL_POOL_SECRET) {
    throw new Error("Invalid credential pool secret");
  }
};

export const isConfigured = query({
  args: { secret: v.string() },
  handler: async (ctx, args) => {
    authorize(args.secret);

    const credentials = await ctx.db.query("codexCredentials").take(1);

    return credentials.length > 0;
  },
});

export const put = mutation({
  args: {
    authJson: v.string(),
    name: v.string(),
    secret: v.string(),
  },
  handler: async (ctx, args) => {
    authorize(args.secret);

    const existing = await ctx.db
      .query("codexCredentials")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .unique();

    if (existing) {
      if (existing.leasedByRunId) {
        throw new Error(`Credential ${args.name} is currently leased`);
      }

      await ctx.db.patch(existing._id, {
        authJson: args.authJson,
        updatedAt: Date.now(),
      });

      return existing._id;
    }

    return await ctx.db.insert("codexCredentials", {
      authJson: args.authJson,
      name: args.name,
      updatedAt: Date.now(),
    });
  },
});

export const acquire = mutation({
  args: {
    runId,
    secret: v.string(),
  },
  handler: async (ctx, args) => {
    authorize(args.secret);

    const current = await ctx.db
      .query("codexCredentials")
      .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", args.runId))
      .unique();

    if (current) {
      return {
        authJson: current.authJson,
        credentialId: current._id,
      };
    }

    const credentials = await ctx.db.query("codexCredentials").collect();

    let available = credentials.find(
      (credential) => credential.leasedByRunId === undefined
    );

    if (!available) {
      for (const credential of credentials) {
        if (credential.leasedByRunId === undefined) {
          continue;
        }

        const leaseholder = await ctx.db.get(credential.leasedByRunId);

        const cleanupPending = Boolean(
          leaseholder && "databaseId" in leaseholder && leaseholder.cleanupKind
        );

        if (
          !leaseholder ||
          ((leaseholder.status === "failed" ||
            leaseholder.status === "ended") &&
            !cleanupPending)
        ) {
          available = credential;
          break;
        }
      }
    }

    if (!available) {
      return null;
    }

    await ctx.db.patch(available._id, { leasedByRunId: args.runId });

    return {
      authJson: available.authJson,
      credentialId: available._id,
    };
  },
});

export const saveAndRelease = mutation({
  args: {
    authJson: v.string(),
    credentialId: v.id("codexCredentials"),
    runId,
    secret: v.string(),
  },
  handler: async (ctx, args) => {
    authorize(args.secret);

    const credential = await ctx.db.get(args.credentialId);

    if (credential?.leasedByRunId !== args.runId) {
      throw new Error("Credential is not leased to this run");
    }

    await ctx.db.patch(args.credentialId, {
      authJson: args.authJson,
      leasedByRunId: undefined,
      updatedAt: Date.now(),
    });
  },
});

export const save = mutation({
  args: {
    authJson: v.string(),
    credentialId: v.id("codexCredentials"),
    runId,
    secret: v.string(),
  },
  handler: async (ctx, args) => {
    authorize(args.secret);

    const credential = await ctx.db.get(args.credentialId);

    if (credential?.leasedByRunId !== args.runId) {
      throw new Error("Credential is not leased to this run");
    }

    await ctx.db.patch(args.credentialId, {
      authJson: args.authJson,
      updatedAt: Date.now(),
    });
  },
});

export const release = mutation({
  args: {
    credentialId: v.id("codexCredentials"),
    runId,
    secret: v.string(),
  },
  handler: async (ctx, args) => {
    authorize(args.secret);

    const credential = await ctx.db.get(args.credentialId);

    if (credential?.leasedByRunId !== args.runId) {
      return;
    }

    await ctx.db.patch(args.credentialId, { leasedByRunId: undefined });
  },
});

export const checkpoint = mutation({
  args: {
    authJson: v.string(),
    release: v.boolean(),
    runId,
    secret: v.string(),
  },
  handler: async (ctx, args) => {
    authorize(args.secret);

    const credential = await ctx.db
      .query("codexCredentials")
      .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", args.runId))
      .unique();

    if (!credential) {
      return false;
    }

    await ctx.db.patch(credential._id, {
      authJson: args.authJson,
      leasedByRunId: args.release ? undefined : args.runId,
      updatedAt: Date.now(),
    });

    return true;
  },
});

export const releaseRun = mutation({
  args: { runId, secret: v.string() },
  handler: async (ctx, args) => {
    authorize(args.secret);

    const credential = await ctx.db
      .query("codexCredentials")
      .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", args.runId))
      .unique();

    if (credential) {
      await ctx.db.patch(credential._id, { leasedByRunId: undefined });
    }
  },
});
