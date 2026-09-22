# @workspace/harbor-evals

Harbor evaluations for the production DHIS2 triage workflow. The package pins
`harbor==0.20.0`, uses a Harbor-native Vercel Sandbox environment, emits ATIF
trajectories, and uses Harbor's standard task verifier.

## Architecture

Each Harbor trial has four parts:

1. `VercelSandboxEnvironment` creates and bootstraps the same production Vercel
   Sandbox used by normal triage runs.
2. `TriageWorkflowAgent` invokes Harbor's internal `execute-case.ts` workflow
   executor with the task's Jira key and Harbor-owned sandbox name. The executor
   calls only production APIs from `@workspace/triage-agent`; the production
   workflow attaches to that sandbox instead of creating or deleting a second
   environment.
3. The executor writes one neutral, schema-validated `run.json` without loading
   expectations or grading. The adapter converts its UI-message transcript and
   aggregate workflow metrics to
   `trajectory.json` in Harbor's ATIF format.
4. Harbor uploads the agent logs into the sandbox, switches it to
   `no-network`, and runs the task's standard `tests/test.sh`. The bundled
   deterministic grader writes `/logs/verifier/reward.json` and
   `/logs/verifier/comparison.json`.

The run-record schema, dataset, comparison logic, process parsers, deterministic
grader, task generator, and Harbor adapters are all owned by this package.
`@workspace/triage-agent` owns only the production agent and runtime and never
depends on Harbor. The verifier is the only component that compares a run with
the dataset or produces a grade.

All Harbor rewards use the conventional 0–1 scale:

- `workflow_completed` is 1 when the workflow produced a valid result and 0
  otherwise.
- `hard_grader` is the fraction of hard assertions that passed.
- `reward` equals `hard_grader` for a completed workflow and is 0 otherwise.

The evaluated model never receives Jira comments or expected answers.
`expected.json` is uploaded with the tests only after the agent finishes.

## Dataset

The tracked Harbor local dataset is:

```text
packages/harbor-evals/triage/
```

Each child directory is a self-contained task with its own instruction,
metadata, expectations, selected graders, and verifier. To add a case, copy a
comparable task directory and edit its files directly. The dataset-wide
conventions and authoring workflow are documented in `triage/README.md`.

Task-specific `tests/grader.ts` files compose reusable percentage graders from
`src/graders/`. Their generated `grader.mjs` bundles are gitignored build
artifacts. Build them after changing a grader or adding a task:

```bash
pnpm graders:build
```

`pnpm eval` and `pnpm eval:case` build those bundles automatically. The
gitignored `legacy-runs/` directory preserves earlier standalone run records for
explicit replay without making them a second evaluation interface.

## Setup

Requirements:

- Node 20+ and pnpm 10.33.4
- Python 3.12–3.14 and `uv`
- the web and database environment described in
  `packages/triage-agent/README.md`, normally started with `pnpm dev`

Install both dependency sets:

```bash
pnpm install --frozen-lockfile
cd packages/harbor-evals
uv sync --locked
uv run harbor --version
```

`run-harbor.ts` loads `packages/triage-agent/.env.local`. In addition to the
normal production workflow settings, configure a Better Auth API key there:

```dotenv
TRIAGE_HARBOR_API_KEY=sf_harbor_<returned-once-by-better-auth>
```

Create the key as the operator with the `harbor` configuration; the server
grants its fixed `{"triage":["start","read"]}` permissions. Better Auth returns
the raw key only when it is created. The Harbor driver sends it as `x-api-key`
to production web APIs; it never connects to the database directly. The API rejects
sandbox attachment, run starts, status polling, streams, and results without
the matching permission. Keep the key, Vercel credentials, model credentials,
and database credentials in the existing secret stores; do not commit them to
this package.

## Run

These are the only public evaluation entry points.

One task:

```bash
pnpm eval:case DHIS2-21870
```

Regrade a saved production run without rerunning the model:

```bash
pnpm eval:case DHIS2-21870 --replay-run /absolute/path/to/run.json
```

Replay still creates the Harbor environment and executes its no-network
verifier. The resulting job is named `regrade-...` so it cannot be confused
with a fresh agent attempt.

The full dataset:

```bash
pnpm eval
```

The production harness defaults to Claude Code. Select Codex with:

```bash
TRIAGE_HARNESS_PROVIDER=codex pnpm eval:case DHIS2-21870
```

Harbor runs serially by default. Increase concurrency only when the production
workflow has enough isolated DHIS2 and credential capacity:

```bash
HARBOR_N_CONCURRENT=2 pnpm eval
```

During the agent phase, the sandbox has public network access because bootstrap,
Jira, model, and workflow integrations require it. Harbor applies the generated
task's verifier override before grading, so grading runs without network access.

The useful outputs for each trial are:

- `agent/run.json`: validated production run record
- `agent/trajectory.json`: ATIF trajectory
- `verifier/reward.json`: Harbor reward
- `verifier/comparison.json`: deterministic grading details

## Checks

```bash
pnpm graders:build
pnpm test
pnpm typecheck
pnpm lint
pnpm build
uv run python -m compileall -q harbor_adapter
uv run python -m unittest discover -s harbor_adapter -p 'test_*.py'
uv run harbor run --print-config -c harbor.yaml
```
