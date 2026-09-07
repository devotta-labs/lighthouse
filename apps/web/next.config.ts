import { resolve } from "node:path";
import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/*": [
      "../../pnpm-workspace.yaml",
      "../../packages/agent-runtime/src/harness/codex/login-runner.mjs",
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
    "@workspace/agent-runtime",
    "@workspace/backend",
    "@workspace/dhis2-agent-core",
    "@workspace/ui",
    "@workspace/triage-agent",
  ],
};

export default withWorkflow(nextConfig);
