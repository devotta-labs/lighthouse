# shadcn/ui monorepo template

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

The app uses Better Auth through the official Convex component. Configure these
values on the Convex deployment before starting the workspace:

```bash
pnpm --dir packages/backend exec convex env set BETTER_AUTH_SECRET "$(openssl rand -base64 32)"
pnpm --dir packages/backend exec convex env set SITE_URL http://localhost:3000
pnpm --dir packages/backend exec convex env set TRIAGE_WORKFLOW_SECRET "<shared workflow secret>"
```

Copy the URLs created by `convex dev` into `apps/web/.env.local`, along with the
same workflow secret:

```dotenv
NEXT_PUBLIC_CONVEX_URL=https://your-deployment.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://your-deployment.convex.site
CONVEX_URL=https://your-deployment.convex.cloud
TRIAGE_WORKFLOW_SECRET=<shared workflow secret>
```

Configure the same values in the web deployment environment.

`pnpm dev` runs the idempotent Convex seed on startup. It creates the demo
operator used by the login page:

- Email: `operator@software-factory.local`
- Password: `factory-demo`

Public registration is disabled.
