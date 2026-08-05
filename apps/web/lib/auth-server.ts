import { convexBetterAuthNextJs } from "@convex-dev/better-auth/nextjs";
import { preloadQuery } from "convex/nextjs";
import type { Preloaded } from "convex/react";
import type { FunctionArgs, FunctionReference } from "convex/server";

import { isAuthError } from "@/lib/auth-error";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL ?? "http://127.0.0.1:3210";
const convexSiteUrl =
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? "http://127.0.0.1:3211";

const authServer = convexBetterAuthNextJs({
  convexSiteUrl,
  convexUrl,
  jwtCache: {
    enabled: true,
    isAuthError,
  },
});

export const { getToken, handler, isAuthenticated } = authServer;

export async function preloadAuthQuery<
  Query extends FunctionReference<"query">,
>(query: Query, args: FunctionArgs<Query>): Promise<Preloaded<Query>> {
  const token = await getToken();
  return preloadQuery(query, args, { token, url: convexUrl });
}
