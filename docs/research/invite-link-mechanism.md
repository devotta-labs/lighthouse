# Manual invite-link mechanism in Better Auth + Convex

Research for issue #39 (part of #37). Investigated against installed sources
(`better-auth@1.6.25`, `@convex-dev/better-auth@0.12.5`) and official docs.
File paths below refer to `packages/backend/node_modules/...` at those versions.

Note on location: `docs/` had no research-notes convention (only `docs/agents/`),
so this file establishes `docs/research/` per the wayfinder default.

## Scenario

An admin creates a user and receives a one-time invite URL to paste into Slack
(no email infrastructure, none planned). The invitee opens the link and sets
their own name and password. Sign-up is disabled in production
(`emailAndPassword.disableSignUp: !allowSignUp` in
`packages/backend/convex/auth.ts`), and the repo already has a server-side
bypass precedent: `createSeedAuth` builds an auth instance with
`allowSignUp: true` and is called only from a Convex internal action
(`packages/backend/convex/seed.ts`), never exposed over HTTP —
`convex/http.ts` registers routes with `createAuth` only.

Relevant baseline facts about this repo's local-install setup:

- The Better Auth `verification` table already exists in the local schema
  (`packages/backend/convex/betterAuth/generatedSchema.ts`), so both
  password-reset tokens and magic-link tokens work with zero schema changes.
- Local install mode explicitly exists to allow "plugins beyond those supported
  for Convex + Better Auth", with schema regeneration via
  `cd convex/betterAuth && npx auth generate`
  (https://labs.convex.dev/better-auth/features/local-install).
- The magic-link plugin is on the officially supported list ("work out of the
  box ... without any required schema changes"); the admin plugin is not on
  that list and would rely on local-install schema regeneration
  (https://labs.convex.dev/better-auth/supported-plugins).
- All Better Auth endpoints are reachable from the browser through the Next.js
  proxy (`apps/web/app/api/auth/[...all]/route.ts` →
  `convexBetterAuthNextJs` in `apps/web/lib/auth-server.ts` → Convex HTTP
  router).

## Option 1 — Captured password-reset URL

Create the user server-side, then mint a reset token and show its URL to the
admin instead of emailing it.

### Is the token obtainable server-side? Yes, two ways

1. **Capture via `sendResetPassword`.** `POST /request-password-reset`
   generates `verificationToken = generateId(24)`, stores it as a
   `verification` row with identifier `reset-password:${token}`, builds
   `url = ${baseURL}/reset-password/${token}?callbackURL=...`, and passes
   `{ user, url, token }` to `emailAndPassword.sendResetPassword`
   (`better-auth/dist/api/routes/password.mjs` lines 73–86). The call is
   wrapped in `runInBackgroundOrAwait`, which **awaits the callback inline
   when no `advanced.backgroundTasks.handler` is configured**
   (`better-auth/dist/context/create-context.mjs` lines 214–224); this repo
   configures none. So a Convex action can build a one-off auth instance
   (same `createAuthOptions` spread, plus a `sendResetPassword` closure that
   writes the URL/token into a local variable), call
   `auth.api.requestPasswordReset({ body: { email, redirectTo } })`, and
   deterministically have the URL before the call returns. Because the
   production `createAuth` does **not** set `sendResetPassword`, the public
   `/request-password-reset` endpoint stays dead (throws
   `RESET_PASSWORD_DISABLED`, password.mjs lines 51–57) — only the
   admin-invoked internal action can mint tokens. Docs:
   https://www.better-auth.com/docs/authentication/email-password#request-password-reset
2. **Direct internal API.** The route body is three lines of
   `ctx.context.internalAdapter.createVerificationValue({ value: userId,
   identifier: \`reset-password:${token}\`, expiresAt })` — replicable via
   `(await auth.$context).internalAdapter`, but the `reset-password:` prefix is
   an undocumented internal format; the capture approach stays on public API.

### Out-of-the-box properties

- **Single-use:** yes. `POST /reset-password` consumes the row via
  `internalAdapter.consumeVerificationValue(id)` (password.mjs line 157);
  a second submit gets `INVALID_TOKEN`.
- **Expiry:** `resetPasswordTokenExpiresIn`, default 3600 s (password.mjs
  line 73). Configurable in `createAuthOptions` — for Slack-shared invites
  something like 7 days is a one-line option.
- **No password needed at creation:** `resetPassword` **creates the
  `credential` account if the user has none** (password.mjs lines 161–166).
  So the invited user can be created without any password at all; a random
  throwaway password is unnecessary.

### User creation primitive (works under either #38 outcome)

- If #38 lands on the **admin plugin**: `auth.api.createUser` — `password` is
  optional ("If not provided, the user will be created without a credential
  account", `better-auth/dist/plugins/admin/routes.mjs` line 110; the hosted
  docs page still claims password is required — the installed source is
  authoritative). Called server-side without headers it skips the session
  check entirely (`if (!session && (ctx.request || ctx.headers)) throw`,
  routes.mjs), so a Convex internal action guarded by the app's own admin
  check works even before Better Auth roles exist. Requires local-install
  schema regen (adds `role`/`banned`/`banReason`/`banExpires` to `user`,
  `impersonatedBy` to `session`,
  https://www.better-auth.com/docs/plugins/admin).
- If #38 lands on **app-side `userProfiles`**: reuse the existing
  `createSeedAuth(ctx).api.signUpEmail` bypass (seed.ts pattern) with a random
  password (immediately superseded by the reset), or admin-plugin-free
  creation is equally possible. No schema regen.

### Invitee page and `disableSignUp` interaction

Neither `/request-password-reset` nor `/reset-password` checks
`disableSignUp` — that guard exists only in `/sign-up/email`
(`better-auth/dist/api/routes/sign-up.mjs` line 144). The flow never fights it
because the user already exists. The invite page (`/invite?token=...&email=...`,
built from the captured token rather than the raw Better Auth redirect URL) is
a small form: password → `authClient.resetPassword({ newPassword, token })`,
then `authClient.signIn.email(...)`, then `authClient.updateUser({ name })` for
the self-chosen name. Wrinkle: both `createUser` and `signUpEmail` require
`name` at creation time, so the admin supplies a placeholder the invitee
overwrites after signing in — the "invitee sets their own name" step is
post-login, not part of token redemption.

### Size

Roughly 120–180 LOC: one internal action (create user + capture URL), an admin
UI copy button, one invite page. Zero schema changes in the `userProfiles`
variant. No visibility into outstanding invites beyond raw `verification` rows
(opaque identifiers, no invited-by audit, revocation means deleting a row whose
token you'd have to have kept).

## Option 2 — Magic-link plugin with captured URL

`better-auth/dist/plugins/magic-link/index.mjs` and
https://www.better-auth.com/docs/plugins/magic-link.

- **First-time user creation: yes.** `GET /magic-link/verify` consumes the
  token and, if no user matches the email, creates one with
  `emailVerified: true` and the `name` passed to `signInMagicLink` — unless
  the **plugin's own** `disableSignUp` option is set (index.mjs lines
  156–168). This is independent of `emailAndPassword.disableSignUp`, so
  email/password sign-up stays closed while magic-link sign-up is open. No
  fight, but a second sign-up surface to reason about.
- **Capture: yes.** `sendMagicLink({ email, url, token, metadata }, ctx)` is
  awaited directly (index.mjs line 92); a Convex-side implementation can
  store the URL for the admin. The public `POST /sign-in/magic-link` endpoint
  would exist for anyone, but it only returns `{ status: true }` — tokens go
  wherever `sendMagicLink` puts them, so strangers can trigger token creation
  (and user creation on verify never happens without the URL) but never see a
  link.
- **Single-use/expiry:** consumed atomically (`consumeVerificationValue`,
  index.mjs line 154; `allowedAttempts` is hard-locked to 1). Default
  `expiresIn` is 300 s — far too short for manual Slack delivery, though
  configurable. Optional hashed token storage (`storeToken: "hashed"`).
- **The decisive flaw: no password is ever set.** The invitee lands signed in
  with a passwordless account. Setting one requires `auth.api.setPassword`,
  which is `createAuthEndpoint.serverOnly` and session-gated
  (`better-auth/dist/api/routes/update-user.mjs` lines 195–228) — meaning an
  extra Convex action that forwards the invitee's session headers. If the
  invitee skips that step they are locked out after the session expires, and
  with no email infrastructure the only recovery is an admin minting another
  link. Officially supported plugin, no schema change, but the invite flow
  becomes sign-in-first, password-later — the wrong shape for this ticket.

Size: ~150–220 LOC (plugin config + storage callback + admin UI + post-login
set-password/name flow with its server-only wrapper).

## Option 3 — Custom `invites` table + `/invite/[token]` page

Own the token lifecycle in Convex; redeem by calling the existing
server-side sign-up bypass.

- **Mechanism:** an `invites` table (`email`, `tokenHash`, `expiresAt`,
  `consumedAt`, `invitedBy`, optional `role` payload). Admin mutation mints a
  random token, stores its hash, returns
  `${SITE_URL}/invite/${token}` for the copy button. The Next.js page shows
  email (read-only) plus name and password fields — the only option where the
  invitee genuinely sets name and password in one step. Submit hits a Convex
  action that validates and consumes the invite (in a mutation, atomically:
  unconsumed and unexpired or fail), then calls
  `createSeedAuth(ctx).api.signUpEmail({ body: { email, name, password } })` —
  the exact pattern already proven in `convex/seed.ts`. `disableSignUp` is
  bypassed the sanctioned way: the permissive instance exists only inside the
  Convex function; the HTTP surface keeps `createAuth` with sign-up disabled.
  With `autoSignIn: false` the page then calls `authClient.signIn.email`.
- **Single-use/expiry:** not out of the box — but both are one field and one
  comparison, and in exchange the app gets what neither Better Auth option
  has: listable pending invites, revocation, re-issue, invited-by audit, and
  arbitrary expiry per invite.
- **Consume-then-signup is two steps** (Convex actions are not transactional
  across component calls): consume in a mutation first, and un-consume if
  `signUpEmail` fails (e.g. 422 user-exists). Small, contained edge case.
- **Role-storage independence:** the invite row carries the intended role.
  Under app-side `userProfiles` (#38 option B) the redeem action writes the
  profile row; under the admin plugin (#38 option A) it calls
  `auth.api.setRole`/`createUser`-style APIs instead. The invite mechanism is
  identical either way, and it needs no Better Auth plugin and no schema
  regeneration in `convex/betterAuth`.

Size: ~200–280 LOC (schema entry, mint/validate/redeem functions, invite page,
admin pending-invites list).

## Comparison

| | 1. Captured reset URL | 2. Magic link | 3. Custom invites table |
|---|---|---|---|
| Single-use | yes, built-in | yes, built-in | 1 field, self-built |
| Expiry | built-in, global option (default 1 h) | built-in (default 5 min) | per-invite, self-built |
| Invitee sets name | post-login `updateUser` (placeholder first) | at link creation or post-login | in the invite form |
| Invitee sets password | reset form (creates credential account) | post-login server-only `setPassword`; lockout risk | in the invite form |
| `disableSignUp` | untouched (user pre-created) | separate plugin-level flag | bypassed via existing `createSeedAuth` pattern |
| Admin visibility/revocation | opaque `verification` rows | opaque `verification` rows | first-class |
| Schema changes | none (`userProfiles` variant) | none | one app table |
| #38 independence | yes | yes | yes |
| Size | ~120–180 LOC | ~150–220 LOC | ~200–280 LOC |

## Recommendation

**Option 3: custom `invites` table + `/invite/[token]` page.** It is the only
flow where the invitee sets name and password in a single form (the ticket's
actual UX), it reuses the codebase's one established `disableSignUp` bypass
(`createSeedAuth`, already exercised by `seed.ts`) instead of introducing a
second capture-a-callback idiom, it touches no Better Auth internals or plugin
matrix, and it gives admins the operational surface a manual Slack process
needs — list, copy again, revoke, expire per invite. It is ~80 LOC larger than
Option 1; that delta buys the invite-management UI the admin story implies
anyway. The recommendation is identical under either #38 outcome: the role
rides on the invite row and is applied by the redeem action through whichever
role store #38 selects.

Fallback: if minimizing custom code ever outweighs the one-form UX, Option 1
is sound — the token is cleanly obtainable server-side via an awaited
`sendResetPassword` capture, single-use and expiring out of the box, with the
public reset endpoint remaining disabled. Option 2 is rejected: the
passwordless-account-then-server-only-`setPassword` tail and 5-minute default
expiry make it the worst fit for a no-email, Slack-paste workflow.

## Sources

- `packages/backend/convex/auth.ts`, `convex/seed.ts`, `convex/http.ts`,
  `convex/betterAuth/generatedSchema.ts`, `apps/web/lib/auth-server.ts`,
  `apps/web/lib/auth-client.ts`
- `better-auth@1.6.25` dist: `api/routes/password.mjs`,
  `api/routes/sign-up.mjs` (line 144), `api/routes/update-user.mjs`
  (setPassword, lines 195–228), `plugins/admin/routes.mjs` (createUser),
  `plugins/admin/has-permission.mjs`, `plugins/magic-link/index.mjs`,
  `context/create-context.mjs` (runInBackgroundOrAwait, lines 214–224)
- https://www.better-auth.com/docs/authentication/email-password#request-password-reset
- https://www.better-auth.com/docs/plugins/admin
- https://www.better-auth.com/docs/plugins/magic-link
- https://labs.convex.dev/better-auth/features/local-install
- https://labs.convex.dev/better-auth/supported-plugins
