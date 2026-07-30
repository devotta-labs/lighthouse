# DHIS2 Software Factory

This is a Next.js monorepo template with shadcn/ui.

## Adding components

To add components to your app, run the following command at the root of your `web` app:

```bash
pnpm dlx shadcn@latest add button -c apps/web
```

This will place the ui components in the `packages/ui/src/components` directory.

## Using components

To use the components in your app, import them from the `ui` package.

```tsx
import { Button } from "@workspace/ui/components/button"
```

## Authentication development setup

The app uses Better Auth with a local Convex component so native plugins such as
API keys share the same authentication database. Configure these values on the
Convex deployment before starting the workspace:

```bash
pnpm --dir packages/backend exec convex env set BETTER_AUTH_SECRET "$(openssl rand -base64 32)"
pnpm --dir packages/backend exec convex env set SITE_URL http://localhost:3000
```

The first operator account is created by the seed from deployment environment
variables, so no credentials live in this repository. Choose your own values and
set them on the deployment you develop against:

```bash
pnpm --dir packages/backend exec convex env set SEED_USER_EMAIL you@example.com
pnpm --dir packages/backend exec convex env set SEED_USER_PASSWORD "$(openssl rand -base64 24)"
```

When either variable is missing the seed skips operator creation and only seeds
sample tickets.

Copy the URLs created by `convex dev` into `apps/web/.env.local`:

```dotenv
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://your-deployment.convex.site
CONVEX_URL=https://your-deployment.convex.cloud
```

Configure the same values in the web deployment environment.

`pnpm dev` runs the idempotent Convex seed on startup. It creates the operator
from `SEED_USER_EMAIL` / `SEED_USER_PASSWORD`, seeds sample tickets, and marks
any run that predates workflow capability tokens as failed so it cannot stay
stuck in `queued` or `running`. On deployments that are not seeded, run that
reconciliation once after deploying:

```bash
pnpm --dir packages/backend exec convex run migrations:failRunsWithoutCapability
```

Public registration is disabled.

Harbor authenticates with a Better Auth API key scoped to `triage:start` and
`triage:read`. Sign in as the operator, then create the key once through
Better Auth:

```bash
curl -c /tmp/factory-auth-cookies \
  -H 'origin: http://localhost:3000' \
  -H 'content-type: application/json' \
  -d "{\"email\":\"$SEED_USER_EMAIL\",\"password\":\"$SEED_USER_PASSWORD\"}" \
  http://localhost:3000/api/auth/sign-in/email

curl -b /tmp/factory-auth-cookies \
  -H 'origin: http://localhost:3000' \
  -H 'content-type: application/json' \
  -d '{"configId":"harbor","name":"Local Harbor"}' \
  http://localhost:3000/api/auth/api-key/create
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
