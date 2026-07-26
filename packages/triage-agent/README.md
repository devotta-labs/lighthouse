# @workspace/triage-agent

Runs Claude Code inside a Vercel Sandbox via the AI SDK harness abstraction,
driven from a terminal UI. Authenticates with a Claude Pro/Max subscription.

```
src/agent.ts          HarnessAgent config (Claude Code + Vercel Sandbox)
src/dhis2-sandbox.ts  sandbox bootstrap: Docker, agent-browser, the DHIS2 template
src/tui.ts            entrypoint  (pnpm tui)
bootstrap/            shell scripts the sandbox hooks run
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

## The browser

[agent-browser](https://github.com/vercel-labs/agent-browser) drives Chrome over
CDP, so the agent can reproduce a bug in the UI and not only against the API. It
reaches DHIS2 at `http://localhost:8080` once the stack is up; nothing extra is
exposed, since `ports` only declares which ports get a public route.

The skill is installed twice, by the same CLI: `npx skills add` at the repo root
for this repo's own agents, and again per session into the sandbox project by
`bootstrap/add-skills.sh`. Both pass `--agent universal --agent claude-code`
(repeat the flag; a comma-separated list is rejected), so the sandbox gets the
same layout as the repo — the file in `.agents/skills/`, `.claude/skills/`
symlinked to it. It is a discovery stub: it points the agent at `agent-browser
skills get core`, which the CLI serves itself, so the guidance always matches
the installed binary.

The sandbox install is project-scoped, so it has to run in `onSession` against
`sessionWorkDir`: `onBootstrap` sees the sandbox's default working directory,
which is the _parent_ of the per-session workdir the agent runs in, and
project-skill discovery only walks up to a repository root that does not exist
there. Being per-session also means it is always current, which is why nothing
runs `skills update`.

Discovery, not `HarnessAgent({ skills })`, is what surfaces it, which keeps the
file verbatim rather than reducing it to `name` and `description`. That relies on
the bridge leaving the Agent SDK's `settingSources` at its default and omitting
`skills`, which enables everything discovered — an adapter internal, not a
documented API. If the browser skill ever stops triggering, check that first. The
script asserts the file landed, so an install failure is loud; discovery going
quiet would not be.

`bootstrap/install-agent-browser.sh` runs in `onBootstrap`, so Chrome and its
system libraries are baked into the snapshot keyed by `bootstrapHash`; bumping
that hash means paying for the install again. Every `dnf` package lives in
`install-packages.sh`, as one transaction, because dnf takes a global lock —
concurrent installs would serialize anyway. What follows it is independent and
runs concurrently: the Compose plugin download, and npm plus Chrome. The three
session steps (DHIS2 template, `dockerd`, the skill) are concurrent too.
`upgrade-agent-browser.sh` runs per session because the snapshot otherwise
freezes the version it was baked with, and a stale binary serves stale skill
content. It cannot fail a session: `upgrade` exits non-zero when npm is
unreachable, and reinstalls rather than skipping when the registry lookup itself
fails. Chrome is left out of it — `agent-browser install` tracks the Stable
channel, so calling it per session would eventually land one session with a fresh
~170 MB download.

`install-ffmpeg.sh` covers agent-browser's video recording, which needs an
`ffmpeg` with `libvpx` and `libx264`; the two `grep` assertions are what check
that. The build is pinned to one BtbN release and checksummed, so when that
release eventually rotates away the bootstrap fails on the download rather than
installing something unverified — bump the tag, archive name and hash together.
`xz` comes from `install-packages.sh`, which asserts it landed because `dnf
--skip-broken` would otherwise drop it silently and the failure would surface as
a confusing `tar` error.

The agent renders pages while holding a live OAuth token under
`permissionMode: 'allow-all'`, with no `--allowed-domains` containment. Instead
`src/agent.ts` tells it to treat page content as data rather than instructions
and to report injection attempts as findings — a prompt-level guarantee, not a
sandbox-level one. It is also licensed to change DHIS2 state through the UI,
since that instance is a throwaway.

## The DHIS2 template

`dhis2/` is committed next to `src/` and copied into each session verbatim;
`dhis2/README.md` is the agent-facing guide to running it. Four things in it are
load-bearing and easy to undo by accident:

- Heap settings go through `JAVA_TOOL_OPTIONS`, not `JAVA_OPTS`. The distroless
  entrypoint is a bare `java -cp`, which ignores `JAVA_OPTS`.
- The `db` healthcheck deliberately connects over TCP rather than the unix
  socket. During the initdb restore Postgres listens on the socket only, so a
  socket-based check reports ready while the dump is still loading.
- `flyway.repair_before_migration` and `flyway.migrate_out_of_order` are on
  because the image and the dump are chosen independently, so migrations
  routinely run out of order (master against a 2.43 dump, say) and startup
  aborts without them.
- The restore runs with `ON_ERROR_STOP=0`. Published DHIS2 dumps re-create
  extensions and roles the postgis image already provisioned, and those errors
  are expected.

`materializeTemplate` chmods `initdb/*.sh` after writing them because
`writeTextFile` cannot set a mode, and Postgres _sources_ a non-executable init
script instead of executing it — which leaks the script's `set -u` into the
entrypoint shell.

`DHIS2_BOOTSTRAP_HASH` keys the reusable sandbox snapshot, so bump it whenever an
`onBootstrap` step changes what lands in that snapshot — a new package, a new
tool, a different pinned version. A stale value means sessions keep forking a
snapshot built by the previous version of the bootstrap. Edits that only change
how a step fails, such as adding an assertion, do not need one; the reinstall is
not free.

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
- `resources: { vcpus: 8 }` is the Pro plan ceiling (8 vCPU / 16 GB, 24h). DHIS2
  needs the headroom: Tomcat and Postgres run side by side, and Flyway
  migrations against a full demo database are memory-hungry.
- `ports: [4000, 8080]`. 4000 is where the Claude Code bridge binds inside the
  sandbox, which the adapter reaches over a sandbox-proxied WebSocket; 8080 is
  DHIS2, if the agent starts it.
- `permissionMode: 'allow-all'`. Docker needs Bash, and both `allow-reads` and
  `allow-edits` route every Bash call through an approval prompt, so neither is
  usable here. Triage staying read-only is enforced by the instructions in
  `src/agent.ts`, not by the permission mode.
