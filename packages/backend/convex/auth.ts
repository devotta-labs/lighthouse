import { apiKey } from "@better-auth/api-key";
import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { type BetterAuthOptions, betterAuth } from "better-auth/minimal";
import { admin } from "better-auth/plugins/admin";

import { components } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { env } from "./_generated/server";
import authConfig from "./auth.config";
import authSchema from "./betterAuth/schema";

export const HARBOR_API_KEY_CONFIG_ID = "harbor";
export const HARBOR_API_KEY_PERMISSIONS = {
  triage: ["start", "read"],
} as const;

interface AuthEnvironment {
  secret: string;
  siteUrl: string;
}

function authEnvironment(): AuthEnvironment {
  const siteUrl = env.SITE_URL;
  const secret = env.BETTER_AUTH_SECRET;

  if (!siteUrl) {
    throw new Error("SITE_URL is not configured in Convex");
  }
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is not configured in Convex");
  }

  return { secret, siteUrl };
}

export const authComponent = createClient<DataModel, typeof authSchema>(
  components.betterAuth,
  { local: { schema: authSchema } }
);

export function createAuthOptions(
  ctx: GenericCtx<DataModel>,
  {
    allowSignUp = false,
    environment = {
      secret: "schema-generation-only-secret",
      siteUrl: "http://localhost:3000",
    },
  }: {
    allowSignUp?: boolean;
    environment?: AuthEnvironment;
  } = {}
) {
  const { siteUrl, secret } = environment;

  return {
    appName: "DHIS2 Software Factory",
    baseURL: siteUrl,
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      autoSignIn: false,
      disableSignUp: !allowSignUp,
      enabled: true,
      requireEmailVerification: false,
    },
    plugins: [
      admin({ defaultRole: "user" }),
      apiKey({
        configId: HARBOR_API_KEY_CONFIG_ID,
        defaultPrefix: "sf_harbor_",
        enableSessionForAPIKeys: false,
        permissions: {
          defaultPermissions: HARBOR_API_KEY_PERMISSIONS,
        },
        rateLimit: {
          enabled: true,
          maxRequests: 120,
          timeWindow: 60_000,
        },
        references: "user",
        requireName: true,
      }),
      convex({ authConfig }),
    ],
    secret,
  } satisfies BetterAuthOptions;
}

export function createAuth(ctx: GenericCtx<DataModel>) {
  return betterAuth(
    createAuthOptions(ctx, {
      allowSignUp: false,
      environment: authEnvironment(),
    })
  );
}

export function createSeedAuth(ctx: GenericCtx<DataModel>) {
  return betterAuth(
    createAuthOptions(ctx, {
      allowSignUp: true,
      environment: authEnvironment(),
    })
  );
}

export const { getAuthUser } = authComponent.clientApi();
