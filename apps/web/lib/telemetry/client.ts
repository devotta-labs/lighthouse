import { captureException } from "@sentry/nextjs";
import { isAuthError } from "@/lib/auth-error";

export function captureAppError(error: unknown): void {
  captureException(error, {
    tags: { notify: String(!isAuthError(error)), source: "application" },
  });
}

export function captureConvexError(
  error: unknown,
  functionName: string,
  functionType: "mutation" | "action"
): void {
  captureException(error, {
    tags: {
      notify: String(!isAuthError(error)),
      source: "convex_client",
      convex_function: functionName,
      convex_function_type: functionType,
    },
  });
}
