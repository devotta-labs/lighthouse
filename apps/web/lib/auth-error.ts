import { ConvexError } from "convex/values";

const APPLICATION_AUTH_ERROR =
  /(?:^|Uncaught (?:Error|ConvexError): )(?:Unauthenticated|Not authenticated)(?:$|\s)/;

export function isAuthError(error: unknown): boolean {
  const message =
    (error instanceof ConvexError && error.data) ||
    (error instanceof Error && error.message) ||
    "";

  // Application authorization failures should redirect. JWT validation and
  // provider errors must reach the integration's cached-token refresh path.
  return APPLICATION_AUTH_ERROR.test(String(message));
}
