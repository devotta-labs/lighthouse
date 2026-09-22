import type { ErrorEvent, Log, NodeOptions } from "@sentry/nextjs";

type SpanJSON = Parameters<NonNullable<NodeOptions["beforeSendSpan"]>>[0];
type TransactionEvent = Parameters<
  NonNullable<NodeOptions["beforeSendTransaction"]>
>[0];

import { scrubTelemetry } from "./privacy";

export function prepareError(event: ErrorEvent): ErrorEvent {
  // Workflow step exceptions can be retried; their terminal event opts into alerts.
  const workflowRequest = event.request?.url?.includes(
    "/.well-known/workflow/"
  );
  const recovered =
    event.tags?.terminal_failure !== "true" &&
    (event.tags?.terminal_failure === "false" || workflowRequest);
  const unhandled = event.exception?.values?.some(
    (value) => value.mechanism?.handled === false
  );
  event.tags = {
    ...event.tags,
    notify: recovered
      ? "false"
      : String(
          event.tags?.notify === "true" ||
            event.tags?.terminal_failure === "true" ||
            unhandled === true
        ),
  };
  event.user = undefined;
  if (event.request) {
    event.request.data = undefined;
    event.request.cookies = undefined;
    event.request.headers = undefined;
    event.request.query_string = undefined;
  }
  event.breadcrumbs = event.breadcrumbs?.filter(
    (crumb) => crumb.category !== "console"
  );
  // These SDK structures contain only JSON data; the scrubber preserves that shape.
  return scrubTelemetry(event) as ErrorEvent;
}

export const sentryOptions = {
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enabled: Boolean(process.env.NEXT_PUBLIC_SENTRY_DSN),
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? process.env.NODE_ENV,
  sendDefaultPii: false,
  sampleRate: 1,
  tracesSampleRate: 0.1,
  enableLogs: true,
  beforeSend: prepareError,
  beforeSendLog: (log: Log) => scrubTelemetry(log) as Log,
  beforeSendSpan: (span: SpanJSON) => scrubTelemetry(span) as SpanJSON,
  beforeSendTransaction: (event: TransactionEvent) => {
    event.user = undefined;
    event.request = undefined;
    return scrubTelemetry(event) as TransactionEvent;
  },
} as const;
