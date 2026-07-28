# @workspace/harbor-evals

Harbor-native evaluation package for the DHIS2 triage agent. It uses the real
[Harbor Framework](https://github.com/harbor-framework/harbor), pinned to
`harbor==0.20.0` in `pyproject.toml` and `uv.lock`.

## Architecture

The legacy evaluator is workflow-backed: it does not run the model in the
driver process. `packages/triage-agent/evals/run-case.ts` starts the production
web workflow, which runs Claude Code in Vercel Sandbox and persists the result
and artifacts in Convex.

Harbor preserves that behavior:

1. Each directory under `tasks/` is an official Harbor schema 1.3 task generated
   from `dataset.json`.
2. `TriageWorkflowAgent`, an official Harbor `BaseAgent`, invokes the unchanged
   legacy workflow driver for the task's Jira key. The model, system prompt,
   user prompt, DHIS2 sandbox, ticket attachments, tools, and result schema are
   therefore the production implementations rather than a reimplementation.
3. The resulting run record is uploaded to the Harbor task container as
   `/app/run.json`.
4. `TriageVerifier`, an official Harbor `BaseVerifier`, downloads that record
   and calls `src/grade-run.ts`.
5. The grader imports `compareEvaluation` from `@workspace/triage-agent`. Both
   systems consequently use the same strict/informational verdict rules,
   artifact check, Global Shell transcript grader, skill grader, and
   service-worker grader.

The custom verifier is required for equivalence. The generated `tests/test.sh`
is only a portable workflow-completion fallback for inspecting a task without
the monorepo adapter; it does not replace the parity grader.

Jira comments are not model input in either implementation. The production
workflow fetches the public ticket summary, description, reported affected
versions, and attachments. `groundTruth.quote` is grader provenance. Generated
task instructions state this explicitly so Harbor does not accidentally expose
expected answers to the model.

## Setup

Requirements:

- Node 20+ and pnpm 10.33.4 (CI uses Node 22)
- Python 3.12–3.14 and `uv`
- Docker
- the gitignored triage/web/Convex environment described in
  `packages/triage-agent/README.md`
- a running web app and Convex backend, normally `pnpm dev`

Install both dependency sets:

```bash
pnpm install --frozen-lockfile
cd packages/harbor-evals
uv sync --locked
uv run harbor --version # 0.20.0
```

Never put OAuth, OIDC, Convex, model, or Harbor credentials in this package.
Harbor job output is ignored under `jobs/`.

## Dataset

`dataset.json` is the canonical migrated dataset. Generate or validate the
Harbor tasks after editing it:

```bash
pnpm dataset:generate
pnpm dataset:check
```

`dataset.toml` is the Harbor package manifest scaffold. Local runs use `-p
tasks`, because the committed tasks are local source tasks rather than
registry-published task digests.

## Run

One task:

```bash
pnpm eval:case DHIS2-21870
```

The full dataset, deliberately serial to avoid sharing DHIS2/model resources:

```bash
pnpm eval
```

Equivalent direct Harbor command:

```bash
uv run harbor run \
  -p tasks \
  -a harbor_adapter.agent:TriageWorkflowAgent \
  -m anthropic/claude-opus-5 \
  --verifier harbor_adapter.verifier:TriageVerifier \
  --n-concurrent 1 \
  --jobs-dir jobs \
  --yes
```

The legacy baseline remains available:

```bash
cd ../triage-agent
pnpm exec tsx evals/run-case.ts DHIS2-21870
```

## Parity method

A paired comparison uses fresh legacy and Harbor workflow runs on the same git
SHA and dataset revision. Exact prose is not compared because Claude output,
Jira content, App Hub releases, the `core-dev:master` image, and public database
dumps can change. A pair is equivalent when:

- both workflows finish and report a structured result;
- the always-strict overall verdict matches the dataset;
- every `jiraComment` and `verifiedRun` version verdict matches;
- `inferred` checks remain informational, as in the legacy runner;
- required video and configured transcript/process graders have the same rows
  and zero hard mismatches; and
- Harbor's recomputed comparison exactly matches the comparison stored by the
  legacy runner for that Harbor-triggered run.

Use `pnpm parity <legacy-run.json> <harbor-verifier/run.json>` for normalized
comparison. Because outputs are nondeterministic, investigate a differing run
and repeat it; never change an expectation or loosen a grader solely to obtain
parity.

## Checks

```bash
pnpm test
pnpm typecheck
pnpm lint
pnpm build
uv run python -m compileall -q harbor_adapter
uv run harbor run --print-config \
  -p tasks \
  -a harbor_adapter.agent:TriageWorkflowAgent \
  -m anthropic/claude-opus-5 \
  --verifier harbor_adapter.verifier:TriageVerifier \
  --n-concurrent 1
```

See `parity/evidence.json` for committed normalized evidence from the initial
nine-case migration.
