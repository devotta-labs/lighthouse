# Error monitoring and run diagnostics

Lighthouse uses the Devotta Sentry organization with EU storage and the `lighthouse` Next.js project. Error capture is unsampled; request, navigation and Harness attempt traces are sampled at 10%. Harness diagnostics use their real severity in runtime logs and Sentry Logs. Runtime logs remain available when Sentry is disabled or unavailable. Session replay and model input/output capture are not enabled.

## Deployment

1. Set `NEXT_PUBLIC_SENTRY_DSN` in Vercel for each environment that should report errors. Copy it from [the Lighthouse client keys](https://devotta.sentry.io/settings/projects/lighthouse/keys/). The public DSN is an ingestion address, not an administrative credential.
2. Set the build-only `SENTRY_AUTH_TOKEN` using an organization token with source-map upload permission. The build uploads to `devotta/lighthouse` and removes uploaded maps. Builds without a token still work, but production stack traces may remain minified.
3. Deploy the Convex schema/functions before the web app, using the existing `build:deploy` pipeline. The new `runAttempts` table is additive. Its diagnostic records expire after 30 days. Existing run outcomes remain the source of truth for success/failure rates.
4. Redeploy the web app: public environment variables are compiled into the browser bundle. Vercel supplies the environment/release context; outside Vercel set `NEXT_PUBLIC_VERCEL_ENV` explicitly.

No DSN means monitoring is disabled; tests and local builds need no Sentry credentials. The Sentry account and email rule exist, but these deployment settings are still needed before application events arrive.

## Alerts and investigation

[The email rule](https://devotta.sentry.io/monitors/alerts/1289525/) sends Gmail notifications for events tagged `notify:true`:

- Unhandled browser exceptions/rejections and React error boundaries.
- Next.js request failures, final React Query errors, Convex browser mutation/action failures (including those caught by the UI), and captured API/launch exceptions.
- Terminal Harness failures after retries are exhausted.

Recovered Harness attempts and their diagnostic errors have `terminal_failure:false` and `notify:false`. They remain searchable in Sentry. Expected errors returned as ordinary application results are not exceptions. The SDK also suppresses alerts from intermediate Workflow HTTP failures. The terminal event explicitly overrides that suppression. There is no issue-level alert throttle; Sentry's email delivery settings may still batch messages.

Search Sentry by `run_id`, `workflow_run_id`, `step_id`, `attempt`, `stage`, or `provider`. Every observed Harness attempt persists a started/completed/failed record under its workflow capability. Terminal events include the first recorded failure, final failure, and up to 100 attempt records. API error codes, messages, HTTP status and cause chains are retained; Vercel Sandbox error response details are extracted without copying its request credentials. A stable event ID reduces duplicate terminal events if the reporting step is replayed.

An attempt with no completion record indicates missing completion telemetry, not a proven timeout. For forced process termination, check Vercel runtime logs and Workflow event history. In-flight attempts from deployments before this change have no new diagnostic history. Diagnostic writes and SDK flushes are best-effort with bounded waits, so an observability outage cannot replace the original application error. This also means delivery is not guaranteed during network outages or process termination.

## Data handling

Request bodies, request headers/cookies, query strings, user identities and console breadcrumbs are removed. Structured credential/prompt/transcript fields and common credential strings are redacted from events, logs, spans and persisted error details. Model inputs/outputs and replay are disabled. Treat free-form error messages as application data: avoid putting secrets or entire prompts into exceptions. Redaction is defense in depth, not a substitute for careful error messages.

## Convex runtime coverage

Next.js and browser callers report Convex errors that reach them. Exceptions inside Convex scheduled jobs or internal functions that never reach an instrumented caller require [Convex's native Sentry exception reporting](https://docs.convex.dev/production/integrations/exception-reporting). Convex currently restricts that integration to Pro plans. Configure it separately in deployment Settings → Integrations with a Node.js Sentry project if the deployment has that entitlement. This PR does not enable that integration or change the Convex plan; do not assume complete Convex runtime coverage from installing the Next.js SDK.

## Verification before rollout

Run `pnpm check`, `pnpm typecheck`, `pnpm test`, and the production build. In a preview deployment, verify a browser exception and server exception arrive with useful stack traces, then exercise a failing Harness attempt that recovers and a terminal failure. The recovered attempt must remain visible without email, and the terminal event must show the original failure and retry sequence. A previously received Sentry test email verifies the notification destination only, not application instrumentation or source maps.
