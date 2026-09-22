import { resolve } from "node:path";
import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": [
      "../../pnpm-workspace.yaml",
      "../../packages/dhis2-agent-core/bootstrap/*.sh",
      "../../packages/dhis2-agent-core/dhis2/**/*",
      "../../packages/dhis2-agent-core/src/skills/screen-recording/*.mjs",
    ],
  },
  outputFileTracingRoot: resolve(process.cwd(), "../.."),
  serverExternalPackages: [
    "@ai-sdk/harness",
    "@ai-sdk/harness-claude-code",
    "@ai-sdk/harness-codex",
    "@ai-sdk/sandbox-vercel",
  ],
  transpilePackages: [
    "@workspace/backend",
    "@workspace/dhis2-agent-core",
    "@workspace/ui",
    "@workspace/triage-agent",
  ],
};

export default withSentryConfig(withWorkflow(nextConfig), {
  org: "devotta",
  project: "lighthouse",
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
    deleteSourcemapsAfterUpload: true,
  },
});
