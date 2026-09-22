# Lighthouse

Lighthouse helps team members triage DHIS2 tickets with AI agents. Domain terms
and product behavior are described in [CONTEXT.md](CONTEXT.md).

- `apps/web`: Next.js pages, UI, and durable triage and workbench workflows.
- `packages/backend`: Postgres schema (Drizzle), tRPC routers, auth, and shared backend clients.
- `packages/agent-runtime`: execution harnesses and sandbox infrastructure.
- `packages/dhis2-agent-core`: DHIS2 sandbox setup and the skill registry.
- `packages/triage-agent` and `packages/workbench-agent`: agent prompts and tools.
- `packages/harbor-evals`: evaluation tasks, adapters, and graders.
- `packages/ui`: shared UI components used by the web app.

Run `pnpm check`, `pnpm typecheck`, and `pnpm test` from the repository root.
`pnpm build` builds the web app and evaluation graders.

## Development

Use Node.js 24+, the pinned pnpm version, and Docker. Data lives in Postgres,
accessed through Drizzle ORM; the web app talks to it through tRPC and TanStack
Query.

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

Fill in `BETTER_AUTH_SECRET` in `apps/web/.env.local` (for example with
`openssl rand -base64 32`). Keep an existing `BETTER_AUTH_SECRET`;
changing it invalidates sessions.

`pnpm dev` starts Postgres with Docker Compose (host port 5434), applies pending
migrations, and runs `portless lighthouse next dev`. The standard dev URL is
`https://lighthouse.localhost`, and `SITE_URL` must match it. Next.js also prints
its internal localhost port; open the Portless URL. If a previous Portless
configuration uses port 1355, restart the proxy on 443 with
`pnpm exec portless proxy stop` followed by
`pnpm exec portless proxy start --port 443`.

Seed the development operator once with `pnpm db:seed`. It creates the user below
and promotes it to admin. It does not seed tickets.

```text
Email: admin@dhis2.org
Password: district
```

Database commands, all run from the repository root:

- `pnpm db:up`: start Postgres.
- `pnpm db:migrate`: apply migrations from `packages/backend/drizzle`, then
  bootstrap the Workflow Postgres world schemas.
- `pnpm db:generate`: generate a migration after editing
  `packages/backend/src/db/schema.ts`.
- `pnpm db:studio`: open Drizzle Studio.
- `pnpm db:seed`: create the development operator.
- `pnpm db:reset`: drop the database volume, then migrate and seed again.

Put application and agent credentials in `apps/web/.env.local`. The standalone
Harbor CLI still reads `packages/triage-agent/.env.local`.

Background work runs inside the Next.js server process, with no extra services.
Durable triage and workbench workflows use the Workflow SDK Postgres world
(`@workflow/world-postgres`), which keeps its state in the `workflow` and
`graphile_worker` schemas of the same database. `instrumentation.ts` starts its
queue worker on boot and re-enqueues runs that were active when the previous
process stopped. Delayed jobs are stored in the `scheduled_jobs` table; the same
process polls them and runs the hourly maintenance jobs. Inspect workflow runs
with `WORKFLOW_POSTGRES_URL=$DATABASE_URL pnpm --dir apps/web exec workflow web --backend
@workflow/world-postgres`.

### Production

Lighthouse runs as one long-lived Node.js process next to Postgres. See
[docs/self-hosting.md](docs/self-hosting.md) for the Docker Compose deployment.
Bootstrap the first admin with
`pnpm --dir packages/backend admin:bootstrap <email> <name>`. It prints a
generated password once.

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
uses a separate random capability bound to one run;
`CODEX_CREDENTIAL_POOL_SECRET` is used only for the Codex credential pool.
