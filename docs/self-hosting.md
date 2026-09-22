# Self-hosting

Lighthouse runs on a single Linux host with Docker: one Next.js process, one
Postgres, and Caddy for TLS. Agent sandboxes still run on Vercel Sandbox, which
the app reaches over its API with a token, so the host itself stays small. A VPS
with 2–4 vCPUs and 4–8 GB of RAM is enough.

## What runs where

| Concern | Where it lives |
| --- | --- |
| Web app, tRPC, auth | `web` container (`node server.js`, Next.js standalone output) |
| Durable workflows | `@workflow/world-postgres`, started from `instrumentation.ts` inside `web` |
| Workflow queue | Graphile Worker, `graphile_worker` schema, same process |
| Workflow state and streams | `workflow` schema, `LISTEN/NOTIFY` for stream chunks |
| Delayed and hourly jobs | `scheduled_jobs` table, polled by `lib/cron-scheduler.ts` in `web` |
| Uploaded files | `files` table |
| Schema migrations | One-shot `migrate` container before `web` starts |
| TLS and routing | `caddy` container, automatic Let's Encrypt certificates |
| Agent sandboxes | Vercel Sandbox (`VERCEL_TOKEN`, `VERCEL_TEAM_ID`, `VERCEL_PROJECT_ID`) |

## First deployment

Point a DNS record for your domain at the host, open ports 80 and 443, and
install Docker with the Compose plugin. Then:

```bash
git clone <repo> lighthouse && cd lighthouse
cp deploy/.env.example deploy/.env
```

Fill in `deploy/.env`. Generate secrets with `openssl rand -base64 32`, and keep
`BETTER_AUTH_SECRET` stable once users exist. Add any other agent credentials
from `apps/web/.env.local` that production needs. Start the stack:

```bash
docker compose -f deploy/compose.yml up -d --build
```

Compose starts Postgres, runs `pnpm db:migrate` in the `migrate` container
(Drizzle migrations, then the Workflow world bootstrap), and starts `web` only
after that succeeds. Bootstrap the first admin once:

```bash
docker compose -f deploy/compose.yml run --rm migrate \
  pnpm --dir packages/backend admin:bootstrap <email> <name>
```

## Deploying a new version

```bash
git pull
docker compose -f deploy/compose.yml up -d --build
```

The `web` container restarts, so in-flight workflow steps are interrupted. On
boot, the Postgres world re-enqueues every run that was still active and replays
it against the new code. Replays are deterministic only if the workflow and step
code they touch is compatible with the version that started them. When a deploy
changes a workflow's control flow, wait until no triage or workbench runs are
active.

## Operations

- Logs: `docker compose -f deploy/compose.yml logs -f web`.
- Workflow runs: `docker compose -f deploy/compose.yml exec postgres psql -U
  lighthouse` for SQL, or point `workflow web --backend
  @workflow/world-postgres` at the database with `WORKFLOW_POSTGRES_URL` over an
  SSH tunnel.
- Backups: Postgres holds all state, including uploads and workflow history.
  Schedule `pg_dump` (for example
  `docker compose -f deploy/compose.yml exec -T postgres pg_dump -U lighthouse
  -Fc lighthouse > backup.dump`) and copy the dumps off the host.
- Building: `next build` needs a few GB of memory. On a small host, build the
  `web` and `migrate` targets in CI, push them to a registry, and replace
  `build:` with `image:` in `deploy/compose.yml`.
- Scaling: run a single `web` replica. The cron scheduler and the workflow
  worker both run in every replica; job claiming is safe under concurrency, but
  one replica is all this workload needs.
