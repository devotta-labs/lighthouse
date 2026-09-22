import nodePath from "node:path";

import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const { resolve } = nodePath;

const nextConfig: NextConfig = {
  output: "standalone",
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
    "@workflow/world-postgres",
  ],
  transpilePackages: [
    "@workspace/backend",
    "@workspace/dhis2-agent-core",
    "@workspace/ui",
    "@workspace/triage-agent",
  ],
};

export default withWorkflow(nextConfig);
