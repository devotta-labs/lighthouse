import { ConvexError } from "convex/values";

export function isAuthError(error: unknown): boolean {
  const message =
    (error instanceof ConvexError && error.data) ||
    (error instanceof Error && error.message) ||
    "";

  return /auth/i.test(String(message));
}
