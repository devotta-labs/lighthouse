# anti-slop (vendored)

Vendored Oxlint plugin. Upstream is deliberately not published to npm and is
meant to be copied into the repository and owned locally.

- **Source:** https://github.com/dmmulroy/anti-slop
- **Revision:** `c44ef22ca116d0ba62a3ff663a0bd13a3f3fa40b` (main, 2026-09-10, package version 0.1.2)
- **Copied from:** `src/` (RuleTester `*.test.ts` files omitted). Content is
  byte-identical to `skills/install-anti-slop/assets/anti-slop/` at that revision.
- **Entry points:**
  - `./index.ts` — generic plugin, registered as `anti-slop`
  - `./effect/index.ts` — opt-in Effect plugin, registered as `anti-slop-effect`
- **Dependency:** `@oxlint/plugins` pinned exactly to the installed `oxlint`
  version. Upgrade both together.
- **Nested vendor:** `vendor/eslint-stylistic/` carries its own `LICENSE` and
  `UPSTREAM.md`; keep them alongside the code.

## Local deviations

None in the source files. Configuration choices live in the root
`oxlint.config.ts` (e.g. `no-runtime-typeof` runs with `allowInTypeGuards: true`).

## Updating

Fetch the upstream revision you want, diff it against this directory and the
revision above, and port changes while preserving the deviations listed here.
Update the revision line afterwards.
