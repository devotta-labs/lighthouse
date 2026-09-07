import { v } from "convex/values";

import {
  assertManagedCodexAuth,
  CODEX_LOGIN_TIMEOUT_MS,
  codexCredentialName,
} from "../src/codex-sign-in";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { env, mutation, query } from "./_generated/server";
import { requireRole } from "./authHelpers";

const runId = v.union(v.id("triageRuns"), v.id("workbenchRuns"));

async function ownedLogin(
  ctx: QueryCtx | MutationCtx,
  loginId: Id<"codexLogins">
) {
  const user = await requireRole(ctx, "admin");
  const login = await ctx.db.get(loginId);
  if (!login || login.startedByUserId !== user._id) {
    throw new Error("Sign-in attempt not found");
  }
  return login;
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    await requireRole(ctx, "admin");
    const credentials = await ctx.db.query("codexCredentials").take(100);
    return credentials.map((credential) => ({
      id: credential._id,
      name: credential.name,
      email: credential.email,
      planType: credential.planType,
      inUse: credential.leasedByRunId !== undefined,
    }));
  },
});

export const remove = mutation({
  args: { credentialId: v.id("codexCredentials") },
  handler: async (ctx, args) => {
    await requireRole(ctx, "admin");
    const credential = await ctx.db.get(args.credentialId);
    if (credential?.leasedByRunId) {
      throw new Error(
        "Wait for the active run to finish before removing this connection."
      );
    }
    if (credential) {
      await ctx.db.delete(credential._id);
    }
  },
});

export const beginLogin = mutation({
  args: { name: v.string(), secret: v.string() },
  handler: async (ctx, args) => {
    authorize(args.secret);
    const user = await requireRole(ctx, "admin");
    const name = codexCredentialName.parse(args.name);
    const previous = await ctx.db
      .query("codexLogins")
      .withIndex("by_startedByUserId", (q) => q.eq("startedByUserId", user._id))
      .order("desc")
      .first();
    if (previous?.status === "pending" && previous.expiresAt > Date.now()) {
      throw new Error("Complete or cancel your current sign-in attempt first.");
    }
    const existing = await ctx.db
      .query("codexCredentials")
      .withIndex("by_name", (q) => q.eq("name", name))
      .unique();
    if (existing?.leasedByRunId) {
      throw new Error("Wait for the active run to finish before reconnecting.");
    }
    return await ctx.db.insert("codexLogins", {
      expiresAt: Date.now() + CODEX_LOGIN_TIMEOUT_MS,
      name,
      startedByUserId: user._id,
      status: "pending",
    });
  },
});

export const latestLogin = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireRole(ctx, "admin");
    const login = await ctx.db
      .query("codexLogins")
      .withIndex("by_startedByUserId", (q) => q.eq("startedByUserId", user._id))
      .order("desc")
      .first();
    return login
      ? {
          id: login._id,
          expiresAt: login.expiresAt,
          name: login.name,
          status: login.status,
        }
      : null;
  },
});

export const getLogin = query({
  args: { loginId: v.id("codexLogins") },
  handler: async (ctx, args) => {
    const login = await ownedLogin(ctx, args.loginId);
    return { status: login.status, expiresAt: login.expiresAt };
  },
});

export const finishLogin = mutation({
  args: {
    loginId: v.id("codexLogins"),
    status: v.union(v.literal("cancelled"), v.literal("failed")),
  },
  handler: async (ctx, args) => {
    const login = await ownedLogin(ctx, args.loginId);
    if (login.status === "pending") {
      await ctx.db.patch(login._id, { status: args.status });
    }
  },
});

export const completeLogin = mutation({
  args: {
    authJson: v.string(),
    email: v.union(v.string(), v.null()),
    loginId: v.id("codexLogins"),
    planType: v.string(),
    secret: v.string(),
  },
  handler: async (ctx, args) => {
    authorize(args.secret);
    const login = await ownedLogin(ctx, args.loginId);
    // Polling can overlap or retry after a lost response. Never reseed rotated tokens.
    if (login.status === "completed") {
      return;
    }
    if (login.status !== "pending" || login.expiresAt <= Date.now()) {
      throw new Error("This sign-in attempt has ended. Start a new sign-in.");
    }
    assertManagedCodexAuth(args.authJson);
    const existing = await ctx.db
      .query("codexCredentials")
      .withIndex("by_name", (q) => q.eq("name", login.name))
      .unique();
    if (existing?.leasedByRunId) {
      throw new Error("The connection is in use. Wait for the run to finish.");
    }
    const credential = {
      authJson: args.authJson,
      email: args.email ?? undefined,
      name: login.name,
      planType: args.planType,
      updatedAt: Date.now(),
    };
    if (existing) {
      await ctx.db.patch(existing._id, credential);
    } else {
      await ctx.db.insert("codexCredentials", credential);
    }
    await ctx.db.patch(login._id, { status: "completed" });
  },
});

function authorize(secret: string): void {
  if (!env.CODEX_CREDENTIAL_POOL_SECRET) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured in Convex");
  }
  if (secret !== env.CODEX_CREDENTIAL_POOL_SECRET) {
    throw new Error("Invalid credential pool secret");
  }
}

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
