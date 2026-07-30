# @workspace/triage-agent

Runs a configuration-selected coding-agent harness inside a Vercel Sandbox.
Claude Code remains the default and authenticates with a Claude Pro/Max
subscription. The optional Codex adapter uses the official AI SDK harness
adapter and ChatGPT-managed Codex access; it never uses an OpenAI API key or AI
Gateway model billing.

Runs execute in the web app as a durable Workflow DevKit workflow
(`apps/web/workflows/triage`), which imports the agent, the tools and the Convex
sink from this package.

```
src/agent/              provider-neutral HarnessAgent, instructions and tools
src/harness/            shared harness contract and the provider registry
src/harness/claude/     Claude Code settings mapping and adapter
src/harness/codex/      Codex settings mapping, subscription auth, credential pool
src/sandbox/            sandbox bootstrap: Docker, agent-browser, the DHIS2 template
src/jira/               issue fetching, ADF rendering, prompt building
src/runs/               Convex run persistence; start a run in the app, tail its stream
src/skills/             skill definitions shared by the agent and the Codex adapter
bootstrap/              shell scripts the sandbox hooks run
dhis2/                  the Compose template itself, copied into each session
```

A throwaway DHIS2 instance is available to the agent but is not started for it;
`dhis2/README.md` is the agent-facing guide to bringing it up and to swapping the
DHIS2 version, database dump and Postgres version.

## Setup

Linked to the Vercel project `eirikh/dhis2-software-factory`.

```bash
pnpm install
vercel env pull .env.local     # writes VERCEL_OIDC_TOKEN
# Configure provider authentication as described below.
```

`.env.local` always needs `VERCEL_OIDC_TOKEN` for sandbox creation. The token
expires, so re-run `vercel env pull` when sandbox creation starts failing. It is
not forwarded to Codex model authentication.

### Harness selection

The UI selects the adapter for each run:

| Value         | Model authentication                                |
| ------------- | --------------------------------------------------- |
| `claude-code` | `CLAUDE_CODE_OAUTH_TOKEN` from `claude setup-token` |
| `codex`       | A leased ChatGPT `auth.json` stored in Convex       |

Environment configuration:

```dotenv
CLAUDE_CODE_OAUTH_TOKEN=<set in the deployment secret store>
CODEX_CREDENTIAL_POOL_SECRET=<same secret configured in Convex>

# Optional shared settings
TRIAGE_HARNESS_MODEL=<provider-supported model id>
TRIAGE_HARNESS_REASONING_EFFORT=medium
```

Reasoning effort accepts `low`, `medium`, or `high` and defaults to `medium`.
`TRIAGE_HARNESS_MODEL` is optional: Claude Code otherwise keeps
`claude-opus-5`, while Codex uses `gpt-5.6-sol`.

Codex mode rejects `OPENAI_API_KEY`, `CODEX_API_KEY`, and
`AI_GATEWAY_API_KEY` when any is configured. The upstream adapter is also
created with explicit empty OpenAI auth fields, preventing its normal
environment auto-detection from falling back to API or Gateway billing.

Codex credentials are stored in Convex and leased exclusively to one triage run.
Each pool entry must come from a separate ChatGPT login; copying one
`auth.json` into several entries would copy the same refresh token and would not
make concurrent use safe. If every entry is leased, the workflow waits until
one is released.

Configure the same `CODEX_CREDENTIAL_POOL_SECRET` in the Convex deployment and
the web app. Create each credential once in its own `CODEX_HOME`, then add it to
the pool:

```bash
CODEX_HOME=/private/path/codex-slot-1 codex login --device-auth
pnpm --filter @workspace/backend codex:credential \
  slot-1 /private/path/codex-slot-1/auth.json
```

`CONVEX_URL` and `CODEX_CREDENTIAL_POOL_SECRET` must be available to the upload
command. Repeat with a different `CODEX_HOME` for each concurrent slot.

References:

- [OpenAI Codex authentication](https://learn.chatgpt.com/docs/auth)
- [OpenAI Codex access tokens](https://learn.chatgpt.com/docs/enterprise/access-tokens)
- [Maintaining account auth in private automation](https://learn.chatgpt.com/docs/auth/ci-cd-auth)
- [AI SDK Codex harness](https://www.npmjs.com/package/@ai-sdk/harness-codex)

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

Claude Code discovers that project skill. The AI SDK Codex harness does not
discover project skills, so the Codex execution adapter injects the equivalent
discovery stub through `HarnessAgent({ skills })`. Provider-neutral triage
skills are passed through the same typed contract for both adapters.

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

`bootstrap/install-agent-browser.sh` runs in `onBootstrap`, so agent-browser,
Chrome, and the `ffmpeg-static` recording binary are baked into the snapshot
keyed by `bootstrapHash`; bumping that hash means paying for the install again.
The script links FFmpeg into `/usr/local/bin` so recording works without
per-session setup. Every `dnf` package lives in `install-packages.sh`, as one
transaction, because dnf takes a global lock — concurrent installs would
serialize anyway. What follows it is independent and runs concurrently: the
Compose plugin download, and npm plus Chrome. The three session steps (DHIS2
template, `dockerd`, the skill) are concurrent too.
`upgrade-agent-browser.sh` runs per session because the snapshot otherwise
freezes the version it was baked with, and a stale binary serves stale skill
content. It cannot fail a session: `upgrade` exits non-zero when npm is
unreachable, and reinstalls rather than skipping when the registry lookup itself
fails. Chrome is left out of it — `agent-browser install` tracks the Stable
channel, so calling it per session would eventually land one session with a fresh
~170 MB download.

The agent renders pages while holding a live OAuth token under
`permissionMode: 'allow-all'`, with no `--allowed-domains` containment. Instead
`src/agent/triage-agent.ts` tells it to treat page content as data rather than instructions
and to report injection attempts as findings — a prompt-level guarantee, not a
sandbox-level one. It is also licensed to change DHIS2 state through the UI,
since that instance is a throwaway.

## DHIS2 environments

How DHIS2 runs in the sandbox is selectable, so the two can be compared on the
same tickets. `TRIAGE_DHIS2_ENVIRONMENT` picks one:

| Value             | DHIS2 runs as                                    | Template        |
| ----------------- | ------------------------------------------------ | --------------- |
| `image` (default) | released Docker images                           | `dhis2/`        |
| `source`          | a JVM process built from the dhis2-core git tree | `dhis2-source/` |

The value selects the template that is copied into the session, the bootstrap
steps, the snapshot key and the prompt's version-matrix, sandbox and
instrumentation sections. `src/sandbox/environment.ts` is the single place that
knows the difference; `src/agent/prompt.ts` renders the shared sections once per
environment, so an edit to reporting discipline or the App Hub recipe applies to
both.

The source environment trades startup time for insight. A version costs a build
— roughly 10–20 minutes for a line's first build against a warm Maven
repository, seconds to a couple of minutes for a rebuild after an edit — and in
return the agent can read the code that produced a message, raise a log level
without restarting, add a log statement and rebuild one module, attach a
debugger on 8081, and inspect the live JVM with `jcmd`/`jfr`. The prompt allows
all of that but keeps verdicts tied to unmodified builds tested through the UI
or the API. `dhis2-source/README.md` is the agent-facing guide.

Two mechanics differ from the image environment and matter when reading either
template:

- 2.42+ package `dhis-web-server` as an executable Spring Boot war, which
  `start.sh` runs directly. 2.41 has no `dhis-web-server`: it builds
  `dhis-web/dhis-web-portal` as a plain war, which `start.sh` deploys as `ROOT`
  into a per-version Tomcat 9 base. `build.sh` and `artifact.sh` pick the path
  from the worktree's layout, so a version's line is never configured by hand.
- Build with the `embedded` profile only. Adding `jibDockerBuild`, as
  `dhis-2/build-dev.sh` does, switches the packaging to a jar whose classpath
  only makes sense inside the jib image; running it directly fails on a missing
  `jakarta.servlet.ServletContainerInitializer`.

The dump default also differs: the source template pins the 2.41 dump because
its documented path is oldest-to-newest and 2.41 cannot migrate a newer dump.
`stop.sh --reset-db` drops the database but keeps the downloaded dump, which is
what going back down the matrix needs.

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

The provider defaults live in `src/harness/claude/harness.ts` and
`src/harness/codex/harness.ts`. Claude Code defaults to `claude-opus-5`; the adapter
forwards a configured override verbatim to the `claude` CLI, so any value
`claude --model` accepts works. Which ones actually resolve depends on the
subscription tier behind the OAuth token. Codex model values are likewise
forwarded to the Codex SDK/CLI, while no override uses the model pinned by the
installed harness adapter.

Reasoning effort is not a harness setting — the adapter's Claude Agent SDK
query options have no effort field (`createCodex` has `reasoningEffort`; the
Claude Code adapter has no equivalent). For Claude Code the shared
`TRIAGE_HARNESS_REASONING_EFFORT` value goes through
`CLAUDE_CODE_EFFORT_LEVEL`; for Codex it goes directly to the typed adapter
setting. The shared default is `medium`.

Effort and `thinking` are complementary, not alternatives: `thinking` turns
extended thinking on and picks summarized/omitted, effort sets its depth. The
adapter already defaults to `{ type: 'adaptive', display: 'summarized' }`, so
`thinking` is deliberately left unset.

## How Claude Code subscription auth works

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

## How Codex subscription auth works

`@ai-sdk/harness-codex` runs the official `@openai/codex-sdk` and its pinned
Codex CLI inside the Vercel Sandbox. The adapter normally auto-detects OpenAI
API keys, Vercel AI Gateway credentials, or direct-provider settings. This
package disables every one of those paths:

1. Configuration resolution fails if an OpenAI, Codex API, or AI Gateway API
   key is present.
2. `createCodex` receives an explicit `auth.openai` object whose API key, base
   URL, organization, and project values are empty. This prevents environment
   fallback inside the upstream resolver.
3. Before Codex starts, the leased `auth.json` is written to
   `$CODEX_HOME/auth.json`. Resumed workflow slices keep the sandbox copy so a
   refreshed file is never overwritten with the original lease.
4. The sandbox provider checkpoints the current file back to Convex before the
   AI SDK delegates to Vercel's `destroy()`. The checkpoint also releases the
   lease. If it fails, the sandbox is stopped rather than deleted.

This path does not call the OpenAI Platform API with an API key and does not
create API-billed usage. It consumes the ChatGPT account's Codex allowance and
must run only in trusted private automation. `auth.json` is never exposed to the
browser or written to application logs.

## Notes

- One session per run; the workflow slice step (`apps/web/workflows/triage`)
  runs the agent with `destroyOnFinish: true`, so the sandbox is released when
  the turn completes.
- `resources: { vcpus: 8 }` is the Pro plan ceiling (8 vCPU / 16 GB, 24h). DHIS2
  needs the headroom: Tomcat and Postgres run side by side, and Flyway
  migrations against a full demo database are memory-hungry.
- `ports: [4000, 8080]`. 4000 is where the Claude Code bridge binds inside the
  sandbox, which the adapter reaches over a sandbox-proxied WebSocket; 8080 is
  DHIS2, if the agent starts it.
- `permissionMode: 'allow-all'`. Docker needs Bash, and both `allow-reads` and
  `allow-edits` route every Bash call through an approval prompt, so neither is
  usable here. Triage staying read-only is enforced by the instructions in
  `src/agent/triage-agent.ts`, not by the permission mode.
