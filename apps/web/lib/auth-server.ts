import "server-only";

import { convexBetterAuthNextJs } from "@convex-dev/better-auth/nextjs";

import { isAuthError } from "@/lib/auth-error";
import { getConvexSiteUrl, getConvexUrl } from "@/lib/convex-url";

export const {
  getToken,
  handler,
  isAuthenticated,
  preloadAuthQuery,
  fetchAuthQuery,
  fetchAuthMutation,
  fetchAuthAction,
} = convexBetterAuthNextJs({
  convexSiteUrl: getConvexSiteUrl(),
  convexUrl: getConvexUrl(),
  jwtCache: {
    enabled: true,
    expirationToleranceSeconds: 0,
    isAuthError,
  },
});
