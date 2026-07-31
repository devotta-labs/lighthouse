import { v } from "convex/values"

import { env, mutation, query } from "./_generated/server"
import { requireAuthenticatedUser } from "./authHelpers"

function authorize(secret: string): void {
  if (!env.CODEX_CREDENTIAL_POOL_SECRET) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured in Convex")
  }
  if (secret !== env.CODEX_CREDENTIAL_POOL_SECRET) {
    throw new Error("Invalid credential pool secret")
  }
}

export const isConfigured = query({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx)
    if (!env.CODEX_CREDENTIAL_POOL_SECRET) return false

    const credentials = await ctx.db.query("codexCredentials").take(1)
    return credentials.length > 0
  },
})

export const put = mutation({
  args: {
    secret: v.string(),
    name: v.string(),
    authJson: v.string(),
  },
  handler: async (ctx, args) => {
    authorize(args.secret)

    const existing = await ctx.db
      .query("codexCredentials")
      .withIndex("by_name", (q) => q.eq("name", args.name))
      .unique()

    if (existing) {
      if (existing.leasedByRunId) {
        throw new Error(`Credential ${args.name} is currently leased`)
      }
      await ctx.db.patch(existing._id, {
        authJson: args.authJson,
        updatedAt: Date.now(),
      })
      return existing._id
    }

    return await ctx.db.insert("codexCredentials", {
      name: args.name,
      authJson: args.authJson,
      updatedAt: Date.now(),
    })
  },
})

export const acquire = mutation({
  args: {
    secret: v.string(),
    runId: v.id("triageRuns"),
  },
  handler: async (ctx, args) => {
    authorize(args.secret)

    const current = await ctx.db
      .query("codexCredentials")
      .withIndex("by_leasedByRunId", (q) => q.eq("leasedByRunId", args.runId))
      .unique()

    if (current) {
      return {
        credentialId: current._id,
        authJson: current.authJson,
      }
    }

    const credentials = await ctx.db.query("codexCredentials").collect()
    let available = credentials.find(
      (credential) => credential.leasedByRunId === undefined
    )

    if (!available) {
      for (const credential of credentials) {
        if (credential.leasedByRunId === undefined) continue
        const leaseholder = await ctx.db.get(credential.leasedByRunId)
        if (
          !leaseholder ||
          leaseholder.status === "failed" ||
          leaseholder.status === "cancelled"
        ) {
          available = credential
          break
        }
      }
    }

    if (!available) return null

    await ctx.db.patch(available._id, { leasedByRunId: args.runId })
    return {
      credentialId: available._id,
      authJson: available.authJson,
    }
  },
})

export const saveAndRelease = mutation({
  args: {
    secret: v.string(),
    credentialId: v.id("codexCredentials"),
    runId: v.id("triageRuns"),
    authJson: v.string(),
  },
  handler: async (ctx, args) => {
    authorize(args.secret)

    const credential = await ctx.db.get(args.credentialId)
    if (credential?.leasedByRunId !== args.runId) {
      throw new Error("Credential is not leased to this run")
    }

    await ctx.db.patch(args.credentialId, {
      authJson: args.authJson,
      leasedByRunId: undefined,
      updatedAt: Date.now(),
    })
  },
})

export const release = mutation({
  args: {
    secret: v.string(),
    credentialId: v.id("codexCredentials"),
    runId: v.id("triageRuns"),
  },
  handler: async (ctx, args) => {
    authorize(args.secret)

    const credential = await ctx.db.get(args.credentialId)
    if (credential?.leasedByRunId !== args.runId) return
    await ctx.db.patch(args.credentialId, { leasedByRunId: undefined })
  },
})
