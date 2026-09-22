import { apiKey } from "@better-auth/api-key";
import type { BetterAuthOptions } from "better-auth";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";

import type { Db } from "./db/client";
import { getDb } from "./db/client";
import { account, apikey, session, user, verification } from "./db/schema";

export const HARBOR_API_KEY_CONFIG_ID = "harbor";

export const HARBOR_API_KEY_PERMISSIONS = {
  triage: ["start", "read"],
} as const;

interface AuthEnvironment {
  secret: string;
  siteUrl: string;
}

const authEnvironment = (): AuthEnvironment => {
  const siteUrl = process.env.SITE_URL;
  const secret = process.env.BETTER_AUTH_SECRET;

  if (!siteUrl) {
    throw new Error("SITE_URL is not configured");
  }

  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is not configured");
  }

  return { secret, siteUrl };
};

export const createAuthOptions = ({
  allowSignUp = false,
  db = getDb(),
  environment = authEnvironment(),
}: {
  allowSignUp?: boolean;
  db?: Db;
  environment?: AuthEnvironment;
} = {}) =>
  ({
    appName: "DHIS2 Lighthouse",
    baseURL: environment.siteUrl,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { account, apikey, session, user, verification },
    }),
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
      nextCookies(),
    ],
    secret: environment.secret,
  }) satisfies BetterAuthOptions;

const createAuthInstance = (options: Parameters<typeof createAuthOptions>[0]) =>
  betterAuth(createAuthOptions(options));

export type Auth = ReturnType<typeof createAuthInstance>;

let cachedAuth: Auth | undefined;

export const getAuth = (): Auth => {
  cachedAuth ??= createAuthInstance({});

  return cachedAuth;
};

export const createSeedAuth = (db?: Db): Auth =>
  createAuthInstance({ allowSignUp: true, db });
