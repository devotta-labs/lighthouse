import { captureRequestError, withScope } from "@sentry/nextjs";
import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context
) => {
  withScope((scope) => {
    scope.setTag(
      "notify",
      String(!request.path.startsWith("/.well-known/workflow/"))
    );
    captureRequestError(error, request, context);
  });
};
