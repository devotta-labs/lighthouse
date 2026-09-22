import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import { jsPluginSettings, selectJsPlugins } from "ultracite/oxlint/js-plugins";
import next from "ultracite/oxlint/next";
import react from "ultracite/oxlint/react";
import shadcn from "ultracite/oxlint/shadcn";
import tanstack from "ultracite/oxlint/tanstack";

const jsPlugins = selectJsPlugins(["github", "react-doctor"]);

const antiSlop = defineConfig({
  rules: {
    "anti-slop-effect/no-manual-effect-error-tag": "error",
    "anti-slop-effect/no-manual-tag-comparison": "error",
    "anti-slop-effect/no-manual-tagged-construction": "error",
    "anti-slop-effect/no-service-constructor-imports": "error",
    "anti-slop-effect/prefer-effect-match": "error",
    "anti-slop/no-array-filter-map": "error",
    "anti-slop/no-chained-type-assertions": "error",
    "anti-slop/no-conditional-empty-object-spread": "error",
    "anti-slop/no-known-value-widening": "error",
    "anti-slop/no-module-mocking": "error",
    "anti-slop/no-object-parameters": "error",
    "anti-slop/no-react-lazy": "error",
    "anti-slop/no-reduce-accumulator-copy": "error",
    "anti-slop/no-reflect-apply": "error",
    "anti-slop/no-reflect-get": "error",
    "anti-slop/no-runtime-typeof": ["error", { allowInTypeGuards: true }],
    "anti-slop/no-shape-in-symbol-names": "error",
    "anti-slop/no-unknown-parameters": "error",
    "anti-slop/no-unknown-returns": "error",
    "anti-slop/no-unknown-type-aliases": "error",
    "anti-slop/no-unsafe-dictionary-type": "error",
    "anti-slop/no-widen-then-assert": "error",
    "anti-slop/require-readable-spacing": "error",
    "anti-slop/require-safety-comment-for-type-assertion": "error",
    "oxc/no-accumulating-spread": "error",
    "typescript/consistent-indexed-object-style": "off",
    "unicorn/no-immediate-mutation": "off",
    "unicorn/prefer-reflect-apply": "off",
  },
});

export default defineConfig({
  extends: [core, react, next, tanstack, shadcn, antiSlop, jsPlugins],
  ignorePatterns: [
    ...core.ignorePatterns,
    "**/.agent/**",
    "**/.agents/**",
    "**/.claude/**",
    "**/.codex/**",
    "**/.continue/**",
    "**/.cursor/**",
    "**/.gemini/**",
    "**/.opencode/**",
    "**/.pi/**",
    "**/.roo/**",
    "**/.windsurf/**",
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
  jsPlugins: [
    ...jsPlugins.jsPlugins,
    ...shadcn.jsPlugins,
    { name: "anti-slop", specifier: "./tools/oxlint/anti-slop/index.ts" },
    {
      name: "anti-slop-effect",
      specifier: "./tools/oxlint/anti-slop/effect/index.ts",
    },
  ],
  rules: {
    // The compiler reports its unimplemented try/finally lowering as react/todo.
    "react/todo": "off",
    // Convex index predicates and Zod fallbacks require explicit undefined arguments.
    "unicorn/no-useless-undefined": ["error", { checkArguments: false }],
  },
  options: {
    reportUnusedDisableDirectives: "error",
  },
  overrides: [
    {
      files: [
        "apps/web/app/attachment/page.tsx",
        "apps/web/components/artifact-lightbox.tsx",
      ],
      // Signed artifact URLs have unknown dimensions; recordings have no speech tracks.
      rules: {
        "nextjs/no-img-element": "off",
        "jsx-a11y/media-has-caption": "off",
      },
    },
    {
      files: ["apps/web/components/issue-dialog.tsx"],
      // Jira rich text is sanitized with DOMPurify immediately before rendering.
      rules: { "react/no-danger": "off" },
    },
    {
      files: [
        "packages/ui/src/components/breadcrumb.tsx",
        "packages/ui/src/components/field.tsx",
        "packages/ui/src/components/input-group.tsx",
      ],
      // Polymorphic primitives forward semantics and refs; a native tag is chosen by the caller.
      rules: { "jsx-a11y/prefer-tag-over-role": "off" },
    },

    {
      files: ["**/*.test.ts", "**/__tests__/**/*.ts"],
      // Test doubles implement asynchronous SDK contracts; scenarios share ordered state.
      rules: {
        "eslint/require-await": "off",
        "eslint/no-await-in-loop": "off",
        "react-doctor/async-await-in-loop": "off",
      },
    },
    {
      files: ["packages/backend/convex/**/*.ts"],
      // Convex transactions and bounded cleanup batches observe prior writes and limits.
      rules: {
        // Convex filenames form deployed function paths; retain their camelCase API names.
        "unicorn/filename-case": [
          "error",
          { cases: { camelCase: true, kebabCase: true } },
        ],
        "github/filenames-match-regex": [
          "error",
          "^[a-z][a-zA-Z0-9-]*(?:\\.[a-z]+)?$",
        ],
        "eslint/no-await-in-loop": "off",
        // Database writes and authorization reads intentionally complete before dependent work.
        "react-doctor/server-sequential-independent-await": "off",
        "react-doctor/async-await-in-loop": "off",
      },
    },

    {
      files: ["packages/ui/src/components/**/*.{ts,tsx}"],
      // Primitives define the design system; application consumers must follow it.
      rules: {
        "shadcn/no-arbitrary-values": "off",
        "shadcn/no-restyle": "off",
        "shadcn/require-static-classes": "off",
      },
    },
  ],
  settings: jsPluginSettings,
});
