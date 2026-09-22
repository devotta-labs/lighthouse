# Deterministic validation

Lighthouse uses Ultracite 7.12.0 with Oxlint 1.83.0 and Oxfmt 0.68.0. The setup was copied from `devotta-linter` (checkout based on `2210b35ac3ecbd5a3bc2ea42b98f76318a4ba9a5`) and adapted to this Next.js/Convex monorepo. Biome is no longer a dependency or editor formatter.

- `pnpm check`: check formatting and all configured lint rules.
- `pnpm fix`: apply formatting and safe lint fixes; also used by pre-commit.
- `pnpm exec ultracite doctor`: validate the tool installation and configuration.
- `pnpm typecheck`, `pnpm test`, `pnpm build`: validate types, behavior, and builds.

CI runs the same checks. Use the `oxc.oxc-vscode` extension for editor formatting and fixes. Dependencies come from the lockfile; do not use `pnpm dlx` for these commands, since that can select a different validator version.

## Rule sources

`oxlint.config.ts` extends Ultracite core, React, Next.js, TanStack, and shadcn presets, plus the GitHub and React Doctor JavaScript plugins. It also enables all the generic and Effect-specific anti-slop rules configured in `devotta-linter`.

`tools/oxlint/anti-slop/` is copied without source changes. Preserve its licenses and `UPSTREAM.md`. Pin `@oxlint/plugins` and `oxlint` to the same exact version when upgrading. The upstream revision is `c44ef22ca116d0ba62a3ff663a0bd13a3f3fa40b`.

## Project adaptations

Generated Convex bindings, generated Harbor graders, local execution output, agent configuration, and the vendored plugin are excluded. Application source, tests, shared UI primitives, and the validator configuration are checked.

The configuration documents exceptions for Convex's deployed camelCase module names and ordered transactions, asynchronous test doubles, and design-system primitives that own their styles. Signed artifact images, silent recordings, and sanitized Jira HTML retain their existing rendering behavior.

Explicit `undefined` arguments are preserved: Convex predicates and Zod fallbacks can require them. Zod `.catch()` is not Promise recovery; its narrow inline exceptions avoid incorrect Promise rewrites. SDK proxies must preserve method receivers and private state. Ordered stream reads and workflow retries also have documented inline exceptions.

The React compiler's `react/todo` diagnostic is disabled because it reports unsupported compiler lowering, including `try/finally`, rather than an unsafe React pattern. Other React correctness and performance rules remain enabled. Unused lint suppressions are errors.

## References

- [Ultracite documentation](https://www.ultracite.ai/)
- [Oxlint configuration](https://oxc.rs/docs/guide/usage/linter/config)
- [Vendored anti-slop provenance](../../tools/oxlint/anti-slop/UPSTREAM.md)
