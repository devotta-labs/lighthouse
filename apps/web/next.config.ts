import { resolve } from "node:path"
import type { NextConfig } from "next"
import { withWorkflow } from "workflow/next"

const nextConfig: NextConfig = {
  outputFileTracingRoot: resolve(process.cwd(), "../.."),
  outputFileTracingIncludes: {
    "/*": [
      "../../pnpm-workspace.yaml",
      "../../packages/triage-agent/bootstrap/*.sh",
      "../../packages/triage-agent/dhis2/**/*",
    ],
  },
  transpilePackages: [
    "@workspace/backend",
    "@workspace/ui",
    "@workspace/triage-agent",
  ],
  serverExternalPackages: [
    "@ai-sdk/harness",
    "@ai-sdk/harness-claude-code",
    "@ai-sdk/harness-codex",
    "@ai-sdk/sandbox-vercel",
  ],
}

export default withWorkflow(nextConfig)
