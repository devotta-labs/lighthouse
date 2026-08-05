import { resolve } from "node:path";
import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": [
      "../../pnpm-workspace.yaml",
      "../../packages/triage-agent/bootstrap/*.sh",
      "../../packages/triage-agent/dhis2/**/*",
      "../../packages/triage-agent/src/skills/screen-recording/*.mjs",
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
    "@workspace/ui",
    "@workspace/triage-agent",
  ],
};

export default withWorkflow(nextConfig);
