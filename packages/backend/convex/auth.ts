import { createClient, type GenericCtx } from "@convex-dev/better-auth"
import { convex } from "@convex-dev/better-auth/plugins"
import { apiKey } from "@better-auth/api-key"
import { betterAuth, type BetterAuthOptions } from "better-auth/minimal"

import { components } from "./_generated/api"
import type { DataModel } from "./_generated/dataModel"
import { env } from "./_generated/server"
import authConfig from "./auth.config"
import authSchema from "./betterAuth/schema"

export const HARBOR_API_KEY_CONFIG_ID = "harbor"
export const HARBOR_API_KEY_PERMISSIONS = {
  triage: ["start", "read"],
} as const

type AuthEnvironment = {
  siteUrl: string
  secret: string
}

function authEnvironment(): AuthEnvironment {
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

export const authComponent = createClient<DataModel, typeof authSchema>(
  components.betterAuth,
  { local: { schema: authSchema } }
)

export function createAuthOptions(
  ctx: GenericCtx<DataModel>,
  {
    allowSignUp = false,
    environment = {
      siteUrl: "http://localhost:3000",
      secret: "schema-generation-only-secret",
    },
  }: {
    allowSignUp?: boolean
    environment?: AuthEnvironment
  } = {}
) {
  const { siteUrl, secret } = environment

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
    plugins: [
      apiKey({
        configId: HARBOR_API_KEY_CONFIG_ID,
        references: "user",
        defaultPrefix: "sf_harbor_",
        requireName: true,
        enableSessionForAPIKeys: false,
        rateLimit: {
          enabled: true,
          timeWindow: 60_000,
          maxRequests: 120,
        },
        permissions: {
          defaultPermissions: HARBOR_API_KEY_PERMISSIONS,
        },
      }),
      convex({ authConfig }),
    ],
  } satisfies BetterAuthOptions
}

export function createAuth(ctx: GenericCtx<DataModel>) {
  return betterAuth(
    createAuthOptions(ctx, {
      allowSignUp: false,
      environment: authEnvironment(),
    })
  )
}

export function createSeedAuth(ctx: GenericCtx<DataModel>) {
  return betterAuth(
    createAuthOptions(ctx, {
      allowSignUp: true,
      environment: authEnvironment(),
    })
  )
}

export const { getAuthUser } = authComponent.clientApi()
