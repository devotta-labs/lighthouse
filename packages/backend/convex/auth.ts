import { createClient, type GenericCtx } from "@convex-dev/better-auth"
import { convex } from "@convex-dev/better-auth/plugins"
import { betterAuth, type BetterAuthOptions } from "better-auth/minimal"

import { components } from "./_generated/api"
import type { DataModel } from "./_generated/dataModel"
import { env } from "./_generated/server"
import authConfig from "./auth.config"

function authEnvironment() {
  const siteUrl = env.SITE_URL
  const secret = env.BETTER_AUTH_SECRET

  if (!siteUrl) {
    throw new Error("SITE_URL is not configured in Convex")
  }
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is not configured in Convex")
  }

  return { siteUrl, secret }
}

export const authComponent = createClient<DataModel>(components.betterAuth)

function createAuthOptions(
  ctx: GenericCtx<DataModel>,
  { allowSignUp = false }: { allowSignUp?: boolean } = {}
) {
  const { siteUrl, secret } = authEnvironment()

  return {
    appName: "DHIS2 Software Factory",
    baseURL: siteUrl,
    secret,
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      enabled: true,
      disableSignUp: !allowSignUp,
      requireEmailVerification: false,
      autoSignIn: false,
    },
    plugins: [convex({ authConfig })],
  } satisfies BetterAuthOptions
}

export function createAuth(ctx: GenericCtx<DataModel>) {
  return betterAuth(createAuthOptions(ctx))
}

export function createSeedAuth(ctx: GenericCtx<DataModel>) {
  return betterAuth(createAuthOptions(ctx, { allowSignUp: true }))
}

export const { getAuthUser } = authComponent.clientApi()
