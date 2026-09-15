---
name: testing-local-triage
description: Set up a local Lighthouse admin browser session with anonymous Convex and optional real Workbench execution.
---

# Local Lighthouse browser testing

## Devin Secrets Needed

- Workbench Claude execution: `CLAUDE_CODE_OAUTH_TOKEN`.
- Vercel sandbox execution: `VERCEL_TOKEN`, `VERCEL_PROJECT_ID`, `VERCEL_TEAM_ID`.
- Codex is separate: its credential pool must be configured, including
  `CODEX_CREDENTIAL_POOL_SECRET`. Claude availability does not imply Codex availability.
- Local login uses the repository development fixture, not a production password.

## Bootstrap

Use Node >=24 and the repository-pinned pnpm. Install dependencies with
`pnpm install --frozen-lockfile` if needed.

From the repository root, initialize a disposable local deployment:

```sh
CONVEX_AGENT_MODE=anonymous pnpm convex init
pnpm convex env set SITE_URL http://localhost:3000
```

Configure a randomly generated `BETTER_AUTH_SECRET` in the **Convex deployment**
using the Convex CLI. Avoid echoing it or writing plaintext secret files.
The generated frontend `apps/web/.env.local` contains the local deployment URLs.
Auth variables belong in Convex, not the Next.js environment file.

Deploy and seed the local admin:

```sh
pnpm convex dev --once --run seed:development
```

Keep `pnpm convex dev` running from the root. In a separate process, from
`apps/web`, start:

```sh
PORTLESS=0 PORTLESS_URL=http://localhost:3000 pnpm dev
```

Alternatively, the root `pnpm dev` script starts Convex and then the web app.
Do not run both orchestration approaches simultaneously.
Inherit available workflow credentials into the web process. Backend lifecycle
actions may additionally need their Vercel environment variables set in Convex.

## Browser access

Open `http://localhost:3000/workbench`. Use the development account defined in
`packages/backend/src/constants.ts` (`DEVELOPMENT_SEED_USER`).
The seed grants admin role; public signup is disabled.
Complete first-login onboarding: name, appearance, introduction, Open my board.
Then navigate to Workbench via the admin sidebar.

If a reload redirects to login/triage despite a valid client session, confirm
current authentication and navigate via the Workbench sidebar before concluding
that the run is inaccessible. Record the unexpected redirect as a separate issue.

## Workbench timing and output

- Start with Claude when no Codex pool is available; Codex should be unavailable
  in the picker rather than silently selected.
- Distinguish cold Next.js compilation from warm navigation latency. First visits
  to run and launch routes can spend seconds compiling in development.
- Local optimistic states may last only tens of milliseconds. Use read-only
  browser timing instrumentation plus screenshots/recording; do not infer visible
  rendering solely from DOM text.
- Log only request method/path/status and body key names. Workbench launch bodies
  contain a secret workflow capability token.
- The queued strip sits above the composer. Persisted non-active queued turns
  can be deleted; optimistic queued turns have no delete button.
- "Turn finished" alone does not prove output correctness. Verify the answer and
  use the "Worked for ..." control to expand the persisted transcript.
- Keep sandbox prompts small and avoid starting DHIS2 when testing only UI flow.
  End test runs through Run actions when finished and verify cleanup completes.
