# Lighthouse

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

Start the complete local workspace from the repository root:

```bash
pnpm dev
```

Portless exposes the web app at `https://lighthouse.localhost` while assigning
Next.js a free internal port. The development wrapper starts the project-local
Convex deployment, configures Better Auth for the Portless URL, injects the
local Convex URLs into Next.js, and seeds the operator account below.

To wipe all local application and authentication data, stop the development
server and run `pnpm convex:clear`. The next `pnpm dev` recreates the local
deployment.

When Convex starts through `pnpm dev`, its development seed creates this
operator account automatically:

```text
Email: admin@dhis2.org
Password: district
```

This works with both local and cloud development deployments. Production deploys
do not run the development seed. Re-running it is safe; if the operator already
exists it is left unchanged.

Copy the URLs created by `convex dev` into `apps/web/.env.local`:

```dotenv
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://your-deployment.convex.site
CONVEX_URL=https://your-deployment.convex.cloud
```

Configure the same values in the web deployment environment.

`pnpm dev` runs the idempotent Convex development setup on startup. It creates
the operator above and marks any run that predates workflow capability tokens as
failed so it cannot stay stuck in `queued` or `running`. It does not seed sample
tickets. Production deployment does not invoke this setup. Run the
reconciliation alone once after deploying:

```bash
pnpm --dir packages/backend exec convex run migrations:failRunsWithoutCapability
```

Public registration is disabled.

Harbor authenticates with a Better Auth API key scoped to `triage:start` and
`triage:read`. Sign in as the operator, then create the key once through
Better Auth:

```bash
curl -c /tmp/lighthouse-auth-cookies \
  -H 'origin: https://lighthouse.localhost' \
  -H 'content-type: application/json' \
  -d '{"email":"admin@dhis2.org","password":"district"}' \
  https://lighthouse.localhost/api/auth/sign-in/email

curl -b /tmp/lighthouse-auth-cookies \
  -H 'origin: https://lighthouse.localhost' \
  -H 'content-type: application/json' \
  -d '{"configId":"harbor","name":"Local Harbor"}' \
  https://lighthouse.localhost/api/auth/api-key/create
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
