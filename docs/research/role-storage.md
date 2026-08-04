# Where should roles live: Better Auth admin plugin vs app-side `userProfiles.role`

Research for [#38](https://github.com/devotta-labs/dhis2-software-factory/issues/38), part of #37.

> Note on location: `docs/` currently only contains `docs/agents/` (agent workflow docs) and has no
> research-notes convention, so this file establishes `docs/research/` per the ticket's default.

Versions inspected: `better-auth@1.6.25`, `@convex-dev/better-auth@0.12.5` (installed sources under
`node_modules/.pnpm/`), plus this repo's generated local-install component in
`packages/backend/convex/betterAuth/`.

## Context: what this repo has today

- **Local component mode ("local install")**: `packages/backend/convex/auth.ts` creates the client
  with `createClient<DataModel, typeof authSchema>(components.betterAuth, { local: { schema: authSchema } })`.
  The Better Auth tables live in an app-owned component at `packages/backend/convex/betterAuth/`
  (`convex.config.ts`, `schema.ts`, `generatedSchema.ts`, `adapter.ts`), regenerated with
  `cd convex/betterAuth && npx auth generate --output ./generatedSchema.ts`
  (header comment in `packages/backend/convex/betterAuth/generatedSchema.ts`;
  https://labs.convex.dev/better-auth/features/local-install).
- Sign-up is disabled (`disableSignUp: !allowSignUp`, default `allowSignUp = false`); the only way a
  user is created today is the seed action `internal.seed.development`, which calls
  `createSeedAuth(ctx).api.signUpEmail` with `DEVELOPMENT_SEED_USER` (`admin@dhis2.org`) from
  `packages/backend/src/constants.ts`.
- App-side `userProfiles` (`packages/backend/convex/schema.ts`) holds `tokenIdentifier` +
  `onboardingCompletedAt`, keyed by index `by_tokenIdentifier`. Rows are created **lazily** when a
  user completes onboarding (`packages/backend/convex/onboarding.ts`), so a signed-in user may have
  no profile row.
- Next.js server guard pattern (`apps/web/lib/triage/auth.ts`, `apps/web/lib/onboarding-server.ts`):
  `getToken()` from `convexBetterAuthNextJs` (`apps/web/lib/auth-server.ts`), then
  `fetchQuery(api.onboarding.status, {}, { token, url })`, redirect on the result.

A structural fact that shapes both options: **Convex components own their tables**. App code cannot
`ctx.db.query()` a component's tables; it can only call functions the component exposes
(https://docs.convex.dev/components — components are sandboxed from the app and vice versa). The
local install exposes exactly such functions: `packages/backend/convex/betterAuth/adapter.ts`
re-exports `create/findOne/findMany/updateOne/updateMany/deleteOne/deleteMany` built by
`createApi(schema, createAuthOptions)` (source:
`@convex-dev/better-auth/src/client/create-api.ts`). So app code **can** read and write the
component `user` table — via `ctx.runQuery(components.betterAuth.adapter.findMany, ...)` /
`ctx.runMutation(components.betterAuth.adapter.updateOne, ...)` — just not via `ctx.db`. The
local-install docs call this out explicitly
(https://labs.convex.dev/better-auth/features/local-install).

## Option 1 — Better Auth admin plugin

### Does it work under Convex local component mode?

Yes. The integration's "supported plugins" page lists plugins that work *without schema changes*
and says plugins that need schema changes require the local install
(https://labs.convex.dev/better-auth (Supported Plugins page)). This repo already runs the local
install and already uses a schema-extending plugin (`@better-auth/api-key` — the `apikey` table in
`generatedSchema.ts`), so the admin plugin follows the identical, proven workflow:

1. Add `admin()` (exported from `better-auth/plugins/admin`, present in better-auth 1.6.25's
   `package.json` exports; compatible with the `better-auth/minimal` core used here — plugins are
   plain options entries) to `plugins` in `createAuthOptions`.
2. Regenerate: `cd packages/backend/convex/betterAuth && npx auth generate --output ./generatedSchema.ts`.

### What it adds

From `better-auth/dist/plugins/admin/schema.mjs`: `user` gains `role` (string, `input: false` — not
client-settable at sign-up), `banned`, `banReason`, `banExpires`; `session` gains `impersonatedBy`.
From `better-auth/dist/plugins/admin/admin.mjs` + `routes.mjs`: endpoints `setRole`, `listUsers`,
`createUser`, `getUser`, `adminUpdateUser`, `banUser`/`unbanUser`, `impersonateUser`,
`removeUser`, `setUserPassword`, `userHasPermission`, plus a `user.create.before` database hook that
stamps `role: defaultRole` ("user") on every newly created user. Options: `defaultRole`,
`adminRoles` (default `["admin"]`), `adminUserIds` (escape-hatch allowlist), and full custom access
control (`createAccessControl` + `ac.newRole`) — https://www.better-auth.com/docs/plugins/admin.

Permission checks degrade safely for pre-existing rows:
`better-auth/dist/plugins/admin/has-permission.mjs` resolves
`(input.role || options.defaultRole || "user")`, so a user document with **no** `role` field is
treated as `user`. No backfill is required.

### Reading the role in Convex functions

`authComponent.getAuthUser(ctx)` (source: `@convex-dev/better-auth/src/client/create-client.ts`,
`safeGetAuthUser`) does two indexed component reads — `session` by `_id` from
`identity.sessionId`, then `user` by `_id` from `identity.subject` — and returns the **typed
component user doc**. Because local mode types the client with `typeof authSchema`, after schema
regeneration the returned doc includes `role` with no casting. A `requireRole` helper in
`packages/backend/convex/authHelpers.ts` becomes:
`const user = await authComponent.getAuthUser(ctx); if ((user.role ?? "user") !== requiredRole) throw ...`.

Bonus: the convex plugin's default JWT payload is `omit(user, ["id", "image"])`
(`@convex-dev/better-auth/src/plugins/convex/index.ts`, `definePayload` default), so `role` is
already a claim on the Convex identity — `ctx.auth.getUserIdentity()` exposes it with **zero**
reads. Caveat: JWTs live up to 15 minutes (default `expirationSeconds`), so a demoted admin keeps
the old claim until refresh. Use the claim for cheap soft gating; use `getAuthUser` for
authoritative checks.

### Reading the role in the Next.js layout guard

Same shape as the existing onboarding guard: `getToken()` → `fetchQuery(api.<roleQuery>, {}, { token, url })`
→ `redirect()`. The role query is one line on top of the existing exported
`getAuthUser` (`packages/backend/convex/auth.ts` line 106) or a dedicated
`api.users.myRole` query wrapping `authComponent.safeGetAuthUser`. (Decoding the `role` claim out of
the token would also work but adds staleness for no benefit.)

### "List all users with roles" for the admin page

Two workable paths, no join needed in either — `role` sits on the same document as `name`/`email`:

- **Preferred: query the component table directly.** An admin-gated Convex query calls
  `ctx.runQuery(components.betterAuth.adapter.findMany, { model: "user", paginationOpts, ... })`.
  Reactive, paginated (Convex cursors), returns full user docs including `role`.
- **`auth.api.listUsers`** via `const { auth, headers } = await authComponent.getAuth(createAuth, ctx)`
  works too, with two caveats found in source:
  - The Convex adapter throws on `offset` (`@convex-dev/better-auth/src/client/adapter.ts`,
    `findMany`: `if (data.offset) { throw new Error("offset not supported") }`), and `listUsers`
    swallows adapter errors into `{ users: [], total: 0 }`
    (`better-auth/dist/plugins/admin/routes.mjs`, try/catch in `listUsers`). So **never pass
    `offset`** — it silently returns an empty list. Limit/searchValue (`contains`/`starts_with`/
    `ends_with`, post-filter scan) and `sortBy` are supported by the component adapter
    (`@convex-dev/better-auth/src/client/adapter-utils.ts`).
  - `adminMiddleware` requires an authoritative session (`routes.mjs`), i.e. the calling Convex
    function must be invoked by a logged-in admin — fine for the admin page, and the `getAuthUser`
    check above already guarantees it.

`createUser` is a real feature here: with public sign-up disabled, the admin plugin gives a
supported path to add users (email/password/role) from the admin page instead of the seed action.

### Migration / bootstrap

- Existing + future users: nothing to do — missing `role` reads as `user` (see `has-permission.mjs`),
  and the `user.create.before` hook stamps `"user"` on all new users.
- Seed/first admin: `setRole` can't be used (it requires an existing admin session — chicken and
  egg). Two clean options:
  - In `internal.seed.development` (`packages/backend/convex/seed.ts`), after `signUpEmail`, run
    `ctx.runMutation(components.betterAuth.adapter.updateOne, { input: { model: "user", where: [{ field: "email", value: DEVELOPMENT_SEED_USER.email }], update: { role: "admin" } } })`.
  - Or set `adminUserIds: [<id>]` in the plugin options (needs the id, so the seed-time update is
    simpler for this repo).

### Third role later

`role` is a plain string (comma-separated multi-role supported — `parseRoles` in `routes.mjs`).
Adding e.g. `operator` is: define it with `createAccessControl`/`ac.newRole` and pass `ac`+`roles`
to the plugin (server and client), per https://www.better-auth.com/docs/plugins/admin. Permission
semantics (`userHasPermission`, `adminRoles` validation) come for free. Note the schema validator is
`v.string()`-shaped, so no Convex schema change is needed for new role values.

## Option 2 — App-side `userProfiles.role`

### Role checks in Convex functions

Add `role: v.optional(v.union(v.literal("admin"), v.literal("user")))` to `userProfiles` and a
`requireRole(ctx, role)` in `authHelpers.ts`: `ctx.auth.getUserIdentity()` → indexed
`by_tokenIdentifier` lookup → compare. One app-table read, no component round-trips — the cheapest
authoritative check of either option. `setRole` is a small mutation gated by
`requireRole(ctx, "admin")`.

Wrinkle: `userProfiles` rows are created lazily at onboarding completion, so "no row" and "row
without role" must both default to `user`, and promoting someone to admin before they onboard means
inserting a profile row for them out-of-band.

### Next.js layout guard

Identical `fetchQuery` pattern against a `myRole` query reading `userProfiles`. Equivalent to
Option 1 here. (Getting the role into the JWT claim is *not* naturally available — `definePayload`
only receives the Better Auth `user`/`session` objects, which don't include app tables.)

### "List all users with roles" — the structural problem

The component owns `user` (name/email); the app owns `userProfiles` (role). App code cannot
`ctx.db.query` the component table (Convex component isolation), so the admin page query must:

1. `ctx.runQuery(components.betterAuth.adapter.findMany, { model: "user", paginationOpts })`, then
2. join each user doc to `userProfiles` by `tokenIdentifier`. The identity's `subject` **is** the
   component user `_id` (`safeGetAuthUser` queries `user` by `_id: identity.subject` —
   `create-client.ts`), and Convex composes `tokenIdentifier` as `issuer|subject`, so the join key
   is derivable — but it's a per-row app-table lookup on top of every component page, and the
   issuer string couples the join to auth config.

The alternative is a **sync**: the component client supports `triggers` (`createClient` config,
`create-client.ts` / https://labs.convex.dev/better-auth (Triggers feature)) so `user.onCreate`
could mirror rows into an app table. That fixes the read path at the cost of real machinery
(trigger wiring, `authFunctions`, backfill migration, drift risk) — machinery whose only purpose is
to reunite two halves of what is conceptually one record.

### Migration / bootstrap

- Backfill: a one-shot internal mutation (same pattern as
  `packages/backend/convex/migrations.ts`) patching existing profiles to `role: "user"`, or rely on
  "missing role = user" and skip the backfill.
- Seed admin: `seed.ts` must resolve the seed user's component id (adapter `findOne` by email) to
  construct the `tokenIdentifier`, then upsert a `userProfiles` row with `role: "admin"` — more
  moving parts than Option 1's single `updateOne`.

### Third role later

Trivial schema union extension, but every permission rule (`who can set roles`, `who can list`,
future per-resource permissions) is hand-rolled, and there is no equivalent of
`userHasPermission`/ban/impersonation without building it.

## Comparison

| Concern | Admin plugin (component `user.role`) | `userProfiles.role` (app table) |
| --- | --- | --- |
| Works in local component mode | Yes — same workflow as existing `apikey` plugin; regenerate schema | Yes (plain Convex) |
| Role check in Convex fn | `getAuthUser` (2 indexed component reads), typed `role`; JWT claim free for soft gating | 1 indexed app read; cheapest authoritative check |
| Next.js layout guard | `getToken` + `fetchQuery` (existing pattern) | Same |
| List all users w/ role | Single source: component `user` docs already carry role; `adapter.findMany` or `auth.api.listUsers` (no `offset`!) | Forced join across component boundary, or trigger-based sync |
| Bootstrap | Nothing for existing users (`undefined` ⇒ `user`); one `adapter.updateOne` in `seed.ts` for admin | Backfill/lazy-default + id→tokenIdentifier derivation in seed |
| Extra capability | `createUser` (key with sign-up disabled), ban, impersonation, `userHasPermission`, client admin API | None built-in |
| Third role | `createAccessControl` + `roles` option | Union extension + hand-rolled permission logic |
| Risks | `listUsers` + `offset` silently returns empty (adapter limitation); JWT role claim stale ≤15 min | Split-brain user record; lazy profile rows; join/sync complexity |

## Recommendation

**Use the Better Auth admin plugin; store the role on the component `user` table.** This repo is
already on the local install precisely so schema-extending plugins work (the `apikey` table proves
the workflow), and the decisive factor is the admin page: with the plugin, "list all users with
their role" is a single paginated read of one table, while `userProfiles.role` structurally forces
a cross-component join or a trigger-based sync for zero functional gain. The plugin also ships the
exact APIs this app is missing with sign-up disabled (`createUser`, `setRole`, ban), defaults are
safe for existing users without backfill, and a third role slots into `createAccessControl` instead
of hand-rolled checks.

Implementation sketch:

1. Add `admin({ defaultRole: "user" })` from `better-auth/plugins/admin` to `plugins` in
   `createAuthOptions` (`packages/backend/convex/auth.ts`); regenerate
   `packages/backend/convex/betterAuth/generatedSchema.ts`.
2. Add `requireRole` to `packages/backend/convex/authHelpers.ts` using
   `authComponent.getAuthUser(ctx)` and `user.role ?? "user"`.
3. Admin page list: admin-gated query over
   `ctx.runQuery(components.betterAuth.adapter.findMany, { model: "user", paginationOpts })`; never
   pass `offset` to `auth.api.listUsers`.
4. Layout guard: `myRole` query + `fetchQuery` following `apps/web/lib/onboarding-server.ts`.
5. Seed admin: in `packages/backend/convex/seed.ts`, after `signUpEmail`, promote
   `DEVELOPMENT_SEED_USER.email` via `components.betterAuth.adapter.updateOne`.

Keep `userProfiles` for app-lifecycle state (onboarding), not identity/authorization.

## Sources

- Repo: `packages/backend/convex/auth.ts`, `packages/backend/convex/betterAuth/{schema,generatedSchema,adapter,auth}.ts`,
  `packages/backend/convex/{schema,authHelpers,onboarding,seed,migrations}.ts`,
  `packages/backend/src/constants.ts`, `apps/web/lib/{auth-server,onboarding-server}.ts`,
  `apps/web/lib/triage/auth.ts`.
- `better-auth@1.6.25` installed source: `dist/plugins/admin/{schema,admin,routes,has-permission}.mjs`,
  `package.json` exports.
- `@convex-dev/better-auth@0.12.5` installed source: `src/client/{create-client,adapter,create-api,adapter-utils}.ts`,
  `src/plugins/convex/index.ts`.
- Docs: https://www.better-auth.com/docs/plugins/admin,
  https://labs.convex.dev/better-auth (Basic Usage, Authorization, Local Install, Supported Plugins, Triggers),
  https://docs.convex.dev/components.
