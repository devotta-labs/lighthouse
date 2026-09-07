# Lighthouse

Lighthouse helps team members triage DHIS2 tickets with AI agents. Domain terms
and product behavior are described in [CONTEXT.md](CONTEXT.md).

- `apps/web`: Next.js pages, UI, and durable triage and workbench workflows.
- `packages/backend`: Convex schema, queries, mutations, and shared backend clients.
- `packages/agent-runtime`: execution harnesses and sandbox infrastructure.
- `packages/dhis2-agent-core`: DHIS2 sandbox setup and the skill registry.
- `packages/triage-agent` and `packages/workbench-agent`: agent prompts and tools.
- `packages/harbor-evals`: evaluation tasks, adapters, and graders.
- `packages/ui`: shared UI components used by the web app.

Run `pnpm check`, `pnpm typecheck`, and `pnpm test` from the repository root.
`pnpm build` builds the web app and evaluation graders.

## Development

Use Node.js 24+ and the pinned pnpm version. Convex commands run from the Next.js
app, with `apps/web/convex.json` pointing to `packages/backend/convex`. The CLI and
Next.js share `apps/web/.env.local`; no URL copying or custom process supervisor
is needed.

For normal development, log in to Convex and choose the project's development
deployment. You can choose a cloud deployment or an account-linked local one:

```bash
pnpm install
pnpm convex login
pnpm dev:setup
```

`dev:setup` runs `convex init`: it configures the deployment without pushing code,
so you can configure the required backend environment first. On a newly created
development deployment, set the auth secret once and the app origin:

```bash
openssl rand -base64 32 | pnpm convex env set BETTER_AUTH_SECRET
pnpm exec portless get lighthouse --no-worktree | pnpm convex env set SITE_URL
pnpm dev:seed
pnpm dev
```

Keep an existing deployment's `BETTER_AUTH_SECRET`; changing it invalidates
sessions. Cloud project environment defaults can supply these values to new
deployments. `SITE_URL` must match the URL printed by Portless. The hostname is
always `lighthouse.localhost`, including in worktrees. Set it again when
intentionally changing the app origin.

The root `pnpm dev` starts Convex with `convex dev --start "pnpm dev"`. After
the first successful backend push, the web package runs
`portless lighthouse next dev`. Next.js is always launched through Portless,
including when running `pnpm dev` directly from `apps/web`. Convex handles
watching and shutdown, and the selected deployment is honored. No anonymous
mode, auth secret changes, or seeding is forced during startup.

The standard dev URL is `https://lighthouse.localhost`. If a previous Portless
configuration uses port 1355, stop your dev processes and restart the proxy on
443 with `pnpm exec portless proxy stop` followed by
`pnpm exec portless proxy start --port 443`, then set `SITE_URL` again as above.
Next.js also prints its internal localhost port; open the Portless URL.

Put optional application/agent credentials in `apps/web/.env.local`. Set backend
credentials with `pnpm convex env set`; for example, the credential pool secret
must be configured on both sides. The standalone Harbor CLI still reads
`packages/triage-agent/.env.local`.

`pnpm dev:seed` explicitly pushes to the selected **development** deployment and
runs the idempotent seed. It creates the development operator below, promotes it
to admin, and reconciles runs that predate workflow capability tokens. It does
not seed tickets. Normal startup and production builds do not run the seed.

```text
Email: admin@dhis2.org
Password: district
```

### Existing checkout migration

Stop the old dev process. The deployment selection now lives in
`apps/web/.env.local`, rather than `packages/backend/.env.local`. Preserve the
existing `CONVEX_DEPLOYMENT` (or scoped `CONVEX_DEPLOY_KEY`) there, and run
`pnpm dev:setup` to populate its `NEXT_PUBLIC_CONVEX_URL` and
`NEXT_PUBLIC_CONVEX_SITE_URL`. Move application secrets previously loaded from
the repository-root `.env.local` into `apps/web/.env.local` as needed.

To keep an existing local database, also move `packages/backend/.convex` to
`apps/web/.convex` **before** initializing, and only if the destination does not
already exist. Keep the deployment's auth secret. The old `convex:clear` script
was removed because it deleted deployment selection and depended on private CLI
storage paths. Use a separate dev deployment for a clean environment; the
Convex dashboard remains available through `pnpm convex dashboard`.

### Isolated agent/worktree development

For agents that need cloud integrations, create a separate dev deployment in the
existing project, then issue a key scoped to that deployment:

```bash
pnpm convex deployment create dev/your-task --type dev --select --expiration "in 5 days"
pnpm convex deployment token create agent-token --save-env
```

Run these with an existing project selected, or use the full
`team:project:dev/your-task` reference. Configure its environment as above. Each
worktree should have its own deployment. The app uses the fixed
`lighthouse.localhost` hostname, so run one checkout at a time for that hostname.

For a disposable local environment with no account, explicitly opt in on a fresh
checkout:

```bash
CONVEX_AGENT_MODE=anonymous pnpm dev:setup
```

Then configure the environment, seed, and run `pnpm dev` as above. This opt-in is
useful for isolated tests; normal development uses your selected deployment.

### Production builds

Set a production or preview `CONVEX_DEPLOY_KEY` in the hosting environment and
run `pnpm build:deploy` from the repository root. The official `convex deploy
--cmd` integration supplies matching frontend URLs to the build. Set `SITE_URL`
and `BETTER_AUTH_SECRET` on the corresponding Convex deployment. A standalone
`pnpm build` needs `NEXT_PUBLIC_CONVEX_URL` and `NEXT_PUBLIC_CONVEX_SITE_URL` in the
web environment. CI uses explicit build-only URLs and does not deploy.

After an existing production deployment is upgraded, the historical run
reconciliation can be invoked separately:

```bash
pnpm convex run --prod migrations:failRunsWithoutCapability
```

See [the integration research and design](docs/nextjs-convex-integration.md) for
the auth flow, performance decisions, validation, and upstream sources.

Public registration is disabled.

Harbor authenticates with a Better Auth API key scoped to `triage:start` and
`triage:read`. Sign in as the operator, then create the key once through
Better Auth:

```bash
LIGHTHOUSE_ORIGIN="$(pnpm exec portless get lighthouse --no-worktree)"

curl -c /tmp/lighthouse-auth-cookies \
  -H "origin: $LIGHTHOUSE_ORIGIN" \
  -H 'content-type: application/json' \
  -d '{"email":"admin@dhis2.org","password":"district"}' \
  "$LIGHTHOUSE_ORIGIN/api/auth/sign-in/email"

curl -b /tmp/lighthouse-auth-cookies \
  -H "origin: $LIGHTHOUSE_ORIGIN" \
  -H 'content-type: application/json' \
  -d '{"configId":"harbor","name":"Local Harbor"}' \
  "$LIGHTHOUSE_ORIGIN/api/auth/api-key/create"
```

The `harbor` server configuration grants exactly the two triage permissions.
Store the returned `key` value in `packages/triage-agent/.env.local`:

```dotenv
TRIAGE_HARBOR_API_KEY=sf_harbor_<returned-once-by-better-auth>
```

The raw key is returned only once and is never stored by this repository.
Better Auth stores its hashed record, supports expiry and revocation, and
enforces the requested permission on every Harbor API call. Workflow execution
uses a separate random capability bound to one Convex run;
`CODEX_CREDENTIAL_POOL_SECRET` is used only for the Codex credential pool.

Administrators can connect ChatGPT subscriptions in **Settings → Harnesses**.
Lighthouse uses Codex's native device-code login and adds the connection to the
shared pool without a manual credential-file upload. See
[ChatGPT sign-in for Codex](docs/codex-chatgpt-auth.md) for setup, the native
protocol, and the planned move to individual subscriptions.
