import { ConvexError } from "convex/values";

const APPLICATION_AUTH_ERROR =
  /(?:^|Uncaught (?:Error|ConvexError): )(?:Unauthenticated|Not authenticated)(?:$|\s)/u;

export const isAuthError = (cause: unknown): boolean => {
  const message =
    (cause instanceof ConvexError && cause.data) ||
    (cause instanceof Error && cause.message) ||
    "";

  // Application authorization failures should redirect. JWT validation and
  // provider errors must reach the integration's cached-token refresh path.
  return APPLICATION_AUTH_ERROR.test(String(message));
};
