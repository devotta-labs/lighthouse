# ChatGPT sign-in for Codex

Lighthouse keeps AI SDK `HarnessAgent` for all agent execution. Administrators
can now connect a ChatGPT subscription in **Settings → Harnesses** without
preparing or uploading an `auth.json` file. This first version uses the existing
shared credential pool, the accepted fallback before moving to subscriptions
owned by individual Lighthouse users.

## Setup and use

1. Configure `VERCEL_TOKEN`, `VERCEL_TEAM_ID`, and `VERCEL_PROJECT_ID` on the web
   server, as for existing agent sandboxes.
2. Configure the same `CODEX_CREDENTIAL_POOL_SECRET` on the web server and in
   Convex. Deploy the additive Convex schema and functions with the web changes.
3. Enable device-code login in the ChatGPT account's security settings or
   workspace permissions.
4. As a Lighthouse administrator, open **Settings → Harnesses**, name the
   connection, and select **Sign in with ChatGPT**.
5. Open the displayed OpenAI link, enter the one-time code, and complete sign-in.
   Keep Lighthouse open until the connection appears. Reloading the page and
   returning to Harnesses resumes polling the same pending attempt.

Each connection uses its ChatGPT subscription for team runs. Reuse its name to
reconnect, or remove it from the pool when idle. Removal deletes Lighthouse's
stored connection; it does not claim to revoke every session at OpenAI.
Connections cannot be replaced or removed while leased to a run.

## Native authentication and the harness

OpenAI's [app-server authentication API](https://learn.chatgpt.com/docs/app-server#auth-endpoints)
owns OAuth, token persistence, and refresh. The headless device-code flow avoids
the browser flow's localhost callback, which would point to a remote sandbox.
After the initialization handshake, the native request is:

```json
{"id":2,"method":"account/login/start","params":{"type":"chatgptDeviceCode"}}
```

The response supplies `verificationUrl`, `userCode`, and `loginId`. Lighthouse
waits for the matching `account/login/completed` notification, reads account
display information with `account/read`, and stores the complete, unmodified
auth cache written by Codex. It never constructs tokens or calls OAuth refresh
endpoints itself. This is a Codex connection alongside Lighthouse authentication,
not a general-purpose OAuth provider replacing the app's existing login.

A dedicated Vercel Sandbox runs this ceremony over app-server stdio. It contains
no project code, exposes no listening port, creates no resume snapshot, and
expires after 15 minutes. Success and cancellation delete it; native failure
also erases incomplete auth data. Only the one-time code and account display
fields reach the browser. Native stdout/stderr are not copied into run logs.
Login attempts are bound to their initiating administrator, and completion is
atomic and idempotent so retries cannot overwrite subsequently refreshed tokens.

The auth cache still travels into execution sandboxes internally. The
[AI SDK Codex adapter](https://ai-sdk.dev/providers/ai-sdk-harnesses/codex#authentication)
wraps the Codex SDK/CLI and has no ChatGPT login API, even in version 1.0.104
checked on September 7, 2026. Its new authentication-environment option controls
credential discovery; it does not add OAuth. This implementation keeps the
locked adapter 1.0.56 and uses Codex CLI 0.144.5, matching its bundled SDK.

The existing lease and checkpoint implementation preserves the file Codex
refreshes during execution. OpenAI documents this
[restore, run, persist pattern for trusted private automation](https://learn.chatgpt.com/docs/auth/ci-cd-auth).
API keys remain OpenAI's general recommendation for automation; this app
explicitly requires ChatGPT subscription billing. A given credential must have
one active consumer so refresh-token rotation does not race across runs.

## Source code and examples reviewed

- [OpenAI's native login protocol and examples](https://github.com/openai/codex/tree/main/codex-rs/app-server)
  describe managed browser and device-code login. The generated JSON schema
  from CLI 0.144.5 was checked for the exact request and response shapes used here.
- [AI SDK's Codex auth resolution](https://github.com/vercel/ai/blob/main/packages/harness-codex/src/codex-auth.ts)
  shows the supported credential-discovery options.
- [AI SDK's Codex HarnessAgent examples](https://github.com/vercel/ai/tree/main/examples/ai-functions/src/harness-agent/codex)
  demonstrate the execution abstraction retained by Lighthouse.
- The executable local example is
  `packages/agent-runtime/src/harness/codex/login-runner.mjs`; its protocol tests
  cover success, unrelated notifications, redacted failure, and expiry without
  a model call.

## Moving to individual subscriptions

The next migration should associate provider connections with the existing
Lighthouse user ID, derive the billing identity from the authenticated run
initiator, and lease only that user's credentials. Workbench continuation and
service-initiated runs need explicit ownership rules. Any team-pool fallback
should be visible to the user; a depleted personal subscription should not
silently spend another person's allowance.

Claude requires a separate provider flow. Its
[authentication documentation](https://code.claude.com/docs/en/authentication#generate-a-long-lived-token)
describes `claude setup-token` for subscription-backed scripts, which matches
the existing `CLAUDE_CODE_OAUTH_TOKEN` configuration. Its
[Agent SDK quickstart](https://code.claude.com/docs/en/agent-sdk/quickstart)
still says offering third-party Claude login requires prior approval, while a
[June 15 support update](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan)
discusses continuing subscription usage for third-party SDK apps. These sources
do not establish a generally supported embedded login flow. Confirm that route
before adding a public-facing Claude subscription connection; this change
does not alter Claude authentication.
