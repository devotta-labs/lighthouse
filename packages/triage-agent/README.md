# @workspace/triage-agent

Runs Claude Code inside a Vercel Sandbox via the AI SDK harness abstraction,
driven from a terminal UI. Authenticates with a Claude Pro/Max subscription.

```
src/agent.ts          HarnessAgent config (Claude Code + Vercel Sandbox)
src/dhis2-sandbox.ts  sandbox bootstrap: Docker + the DHIS2 Compose template
src/tui.ts            entrypoint  (pnpm tui)
dhis2/                the Compose template itself, copied into each session
```

A throwaway DHIS2 instance is available to the agent but is not started for it;
`dhis2/README.md` is the agent-facing guide to bringing it up and to swapping the
DHIS2 version, database dump and Postgres version.

## Setup

Linked to the Vercel project `eirikh/dhis2-software-factory`.

```bash
pnpm install
vercel env pull .env.local     # writes VERCEL_OIDC_TOKEN
claude setup-token             # add the sk-ant-oat01-… value to .env.local
pnpm tui
```

`.env.local` needs `VERCEL_OIDC_TOKEN` (sandbox creation) and
`CLAUDE_CODE_OAUTH_TOKEN` (model auth). The OIDC token expires — re-run
`vercel env pull` when sandbox creation starts failing.

## Model and effort

`model: 'claude-opus-5'` is set in `src/agent.ts`. The adapter forwards it
verbatim to the `claude` CLI, so any value `claude --model` accepts works — an
alias (`opus`, `sonnet`, `haiku`, `fable`) or a full id. Which ones actually
resolve depends on the subscription tier behind the OAuth token.

Reasoning effort is not a harness setting — the adapter's Claude Agent SDK
query options have no effort field (`createCodex` has `reasoningEffort`; the
Claude Code adapter has no equivalent). It goes through
`CLAUDE_CODE_EFFORT_LEVEL` (`low | medium | high | xhigh | max`), currently
`low`. Opus 5 defaults to `high`.

Effort and `thinking` are complementary, not alternatives: `thinking` turns
extended thinking on and picks summarized/omitted, effort sets its depth. The
adapter already defaults to `{ type: 'adaptive', display: 'summarized' }`, so
`thinking` is deliberately left unset.

## How subscription auth works

`@ai-sdk/harness-claude-code` has no first-class support for this. Its auth
resolver only emits `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`,
`ANTHROPIC_BASE_URL`, or the AI Gateway pair, so `CLAUDE_CODE_OAUTH_TOKEN`
cannot be passed through `createClaudeCode`. So:

1. `createClaudeCode({ auth: { anthropic: {} } })` short-circuits the gateway
   branch and resolves every direct field to `undefined`, so the bridge starts
   with no credentials. Required: Claude Code's docs state `ANTHROPIC_API_KEY`
   "is used instead of your Claude Pro, Max, Team, or Enterprise subscription
   even if you are logged in."
2. `createVercelSandbox({ env })` sets sandbox-wide defaults that every command
   inherits, including the bridge and the `claude` CLI it spawns. This is where
   both `CLAUDE_CODE_OAUTH_TOKEN` and `CLAUDE_CODE_EFFORT_LEVEL` come from.

**Caveats.** Step 2 uses documented Vercel Sandbox behaviour, but the env-var
names are Claude Code internals rather than a harness API, so a CLI upgrade
could break them. Fallbacks, in order: write `$HOME/.claude/settings.json` with
an `env` block from a `sandboxConfig.onSession` hook, or write
`$HOME/.claude/.credentials.json` — the file the CLI's own OAuth login uses.
Sandbox runs draw on the same rate limits as your interactive Claude Code
usage. `.env.local` holds a live credential for your account and is gitignored;
keep it that way.

## Notes

- One session per run; `src/tui.ts` calls `session.destroy()` on exit. Swap for
  `session.detach()` to keep the sandbox warm and resume later.
- `permissionMode: 'allow-all'`. Docker needs Bash, and both `allow-reads` and
  `allow-edits` route every Bash call through an approval prompt, so neither is
  usable here. Triage staying read-only is enforced by the instructions in
  `src/agent.ts`, not by the permission mode.
