# Next.js, Convex, and Better Auth integration

Research and implementation: 2026-09-07. Baseline: `origin/master` at `50ca857`.

## Findings

The existing provider choice is appropriate. The app uses Better Auth's local
Convex component because its admin and Harbor API-key plugins need a custom
schema. Moving authentication into a separate Next.js database would add another
system without solving the observed problems.

The original implementation already used the integration's request-cached token
helper. Several calls to `getToken()` in a React server render do **not** imply
several token endpoint requests. React's cache does not provide that guarantee
in route handlers, however. The unnecessary work was elsewhere:

| Before | Implemented change |
| --- | --- |
| Admin layouts fetched onboarding, then role, in separate HTTP queries | One session-validated `currentUser` query returns display fields, role, and onboarding state |
| The sidebar fetched session display data and a separate role query | Sidebar and ticket actions consume the preloaded, reactive `CurrentUserContext` |
| Every protected page hid server-rendered content until browser authentication completed | Verified server content renders immediately; new queries wait for Convex authentication |
| A custom preload wrapper manually passed a token to `preloadQuery` | Use the integration's native `preloadAuthQuery` and recovery behavior |
| The auth-error matcher classified any occurrence of `auth` as a sign-out error | Match application sign-out errors so token validation failures can reach token recovery |
| A module-level TanStack Query cache could be reused during server rendering | Fresh server clients, one browser client, and cache clearing when the signed-in user changes |
| Attribution loaded a Better Auth session and user just to obtain their ID | Read Better Auth's user ID from the already-validated JWT subject |
| Triage API handlers read a token again after choosing credentials | Carry the token through the request; validate credentials at the data operation |
| Harbor read routes validated the key before an operation that validated it again | The actual Harbor read verifies the key and permission once |
| Workflow result/stream routes trusted JWT presence and accepted arbitrary workflow IDs | Convex validates the session and confirms a matching triage run before Workflow storage is accessed |
| Development forced anonymous mode, polled private CLI files/ports, and could delete deployment selection | Official CLI owns configuration, code generation, watching, frontend startup, and shutdown |
| Startup changed auth environment and seeded automatically | Configure auth once; seed explicitly with a dev-only CLI command |
| Different clients silently fell back to localhost or used different URL variables | All web and workflow clients use the same explicit `NEXT_PUBLIC_CONVEX_*` settings |

The attribution ID change deliberately uses `subject` only as the Better Auth
component's user ID. Application profile ownership remains keyed by
`tokenIdentifier`, which includes the issuer.

## Runtime design

`lib/auth-server.ts` owns the official Better Auth Next.js helpers. The root
layout passes the initial token to the provider. JWT cookie reuse remains
opted in, with zero expiration tolerance, so an expired cached token is not
handed to raw HTTP clients. Convex still verifies tokens; decoding a cookie is
never an authorization decision.

`lib/current-user-server.ts` wraps the `api.users.currentUser` preload in React
`cache()`. The shared layout and any server consumers reuse
`preloadCurrentUser()`, `getCurrentUser()`, and `requireCurrentUser()` within one
render. The cache is never persisted across users or requests. The query exposes
only ID, name, email, role, and onboarding completion; it does not expose session
records, API keys, or password data.

The client boundary renders that verified preload during initial authentication,
then follows the same Convex query reactively. Revocation, onboarding changes,
and role changes update the UI. The integration's auth error boundary handles
session failures. Its subscription and the preloaded hook address the same query
and arguments, so Convex deduplicates them. The sidebar reads `useCurrentUser()`
and adds no extra user/role subscription.

Unpreloaded queries explicitly wait for `useConvexAuth().isAuthenticated`.
For the TanStack Convex bridge, use `convexQuery(fn, "skip")`: merely setting
`enabled: false` does not prevent its cache subscription from creating a Convex
watch. Actions and non-Convex queries use their `enabled` option.

Each public Convex operation retains its own authorization. Layouts provide
navigation and presentation behavior; they are not the security boundary for
queries, mutations, server actions, or route handlers. Administrative operations
still validate the current session and database role. Ordinary authenticated
operations retain their existing JWT-based policy, including the JWT lifetime's
revocation window. Workflows continue using their separate run capabilities.
Starting triage verifies the session or API key before credential-pool access
and Jira requests. Harbor starts retain a preflight check because external work precedes the protected
Convex mutation; that second boundary must independently verify the key.

Workflow result and stream endpoints are different: the data is read outside
Convex. They first call `runs.canAccessWorkflow`, or the equivalent verified
Harbor endpoint, using an indexed workflow lookup. A valid general user session
or triage API key cannot use those routes to inspect a Workbench workflow.

## Development and deployment

`apps/web/convex.json` points the CLI at `packages/backend/convex`. Running the CLI
from the Next.js package makes it generate the correct public URLs in the same
`.env.local` that Next.js loads. Backend sources and generated imports retain
their package boundaries. The root `pnpm convex` command is the single entry
point; the credential upload utility uses the same environment.

The normal flow is login, `convex init`, configure backend environment, optional
`dev:seed`, and `dev`. `convex init` does not push, which avoids the old bootstrap
race with required environment variables. `convex dev --start` starts the web
package only after the backend is ready. Its `dev` command runs
`portless lighthouse next dev`, using the fixed `lighthouse.localhost` hostname
without a worktree prefix. Deployment selection is preserved.

Account-backed cloud development is suitable for integration work. A separate
development deployment and scoped deploy key per agent/worktree avoids sharing
a developer's running environment. Anonymous local mode remains an explicit
option for disposable tests. The README contains both recipes and migration
instructions that preserve an existing local database.

Production/preview deployment uses `convex deploy --cmd` to build with URLs for
the deployment being published. Plain CI builds use explicit build-only URLs
and do not connect to or deploy a production backend.

## Versions and deferred options

Convex is upgraded from 1.42.3 to 1.45.0 across all consumers. Better Auth and its
API-key plugin are aligned at 1.6.30. The Convex integration remains at 0.12.5,
its current release, whose peer range requires Better Auth below 1.7. The local
auth schema was regenerated; its table definitions did not change. Convex's own
generated files were refreshed.

Next.js remains at the installed 16.3.4. Its bundled auth and data-fetching guides
were used. The app no longer inherits library declaration generation, and uses
incremental typechecking. This avoids nonportable inferred declaration errors
when exporting the official helpers from a pnpm workspace.

The upstream provider's `AuthClient` type still incorrectly infers `useSession`
as `never` with Better Auth 1.6. The existing, narrowly documented
`@ts-expect-error` is centralized in `auth-client.ts`; it is not expanded into
casts throughout the application.

Static JWKS could remove a backend key-fetch round trip, but the integration
labels it experimental and it requires an operational key-rotation procedure.
It is not enabled automatically. Shared caching of authenticated responses,
authentication database checks in Next.js Proxy, and a second authentication
provider are unnecessary for this app.

## Validation

- Workspace tests, typechecking, and production build pass.
- Convex tests cover anonymous access, profile isolation, session revocation,
  role changes, and workflow access restricted to triage runs.
- Auth-error tests distinguish application sign-out from token/provider errors.
- The official CLI initialized an isolated local backend, configured auth,
  generated code, seeded, and launched Next.js through `convex dev --start`.
  The disposable deployment was moved out of the checkout after verification;
  the worktree does not preselect anonymous mode.
- Browser checks: seed-account sign-in, triage board, People navigation, and
  sign-out back to login, with no runtime errors.
- HTTP checks: sign-in 200; authenticated board 200 with the current user and board in
  HTML before JavaScript; no auth spinner. Anonymous, forged-JWT, and unrelated
  workflow reads return 401. A revoked session reaches login with 200, redirects
  away from the board with 307, and cannot read workflows (401).
- The host Portless state contained root-owned proxy and certificate-serial
  files. Their contents were preserved while repairing ownership. Plain
  `pnpm dev` now starts the normal HTTPS proxy, Convex, and Next.js. HTTP checks
  pass through the worktree URL using the existing trusted CA.

The production build reports existing workflow filesystem-tracing and
`metadataBase` warnings. Those concern workflow asset packaging and metadata,
not the authentication changes. No production deployment was performed.

The performance evidence is the removal of duplicate queries and immediate
authenticated HTML. These checks are not a production latency benchmark.

## Primary sources

- [Next.js authentication](https://nextjs.org/docs/app/guides/authentication):
  request-scoped DAL caching and authorization close to the data source. Also
  checked `apps/web/node_modules/next/dist/docs/01-app/02-guides/authentication.md`.
- [Convex + Better Auth for Next.js](https://labs.convex.dev/better-auth/framework-guides/next):
  provider wiring, initial tokens, authenticated preload and fetch helpers.
- [Convex + Better Auth authorization](https://labs.convex.dev/better-auth/basic-usage/authorization):
  use Convex readiness for authenticated subscriptions.
- [Experimental auth features](https://labs.convex.dev/better-auth/experimental):
  JWT reuse, the error boundary, and static JWKS tradeoffs.
- [Better Auth's Next.js integration](https://better-auth.com/docs/integrations/next):
  server integration behavior; Convex's framework guide takes precedence for
  hosting Better Auth in Convex.
- [Convex project configuration](https://docs.convex.dev/production/project-configuration):
  custom function locations and generated deployment environment.
- [Convex CLI](https://docs.convex.dev/cli/overview) and installed CLI help/source:
  initialization, deployment selection, `dev --start`, and `deploy --cmd`.
- [Convex agent mode](https://docs.convex.dev/cli/agent-mode): isolated local or
  scoped cloud deployments, including worktree setup.
- [Convex Better Auth 0.12 migration](https://labs.convex.dev/better-auth/migrations/migrate-to-0-12)
  and [local install](https://labs.convex.dev/better-auth/features/local-install):
  compatible Better Auth versions and schema regeneration.

Installed package source was also checked for React token memoization, cached
JWT recovery, `safeGetAuthUser`, and TanStack Query subscription handling.
