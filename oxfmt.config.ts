import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  ignorePatterns: [
    ...ultracite.ignorePatterns,
    "**/.agents/**",
    "**/.claude/**",
    "**/.codex/**",
    "tools/oxlint/anti-slop/**",
    "**/.convex/**",
    "**/.husky/_/**",
    "**/.playwright-mcp/**",
    "packages/backend/convex/**/_generated/**",
    "packages/backend/convex/betterAuth/generatedSchema.ts",
    "packages/harbor-evals/.venv/**",
    "packages/harbor-evals/jobs/**",
    "packages/harbor-evals/legacy-runs/**",
    "packages/harbor-evals/triage/*/tests/grader.mjs",
  ],
});
