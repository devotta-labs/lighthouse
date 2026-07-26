import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import type { HarnessAgentSession } from "@ai-sdk/harness/agent"
import { runAgentTUI, type AgentTUIAgent } from "@ai-sdk/tui"

import { createTriageAgent } from "./agent.ts"

type TriageAgent = ReturnType<typeof createTriageAgent>

function createTUIAgent({
  agent,
  session,
}: {
  agent: TriageAgent
  session: HarnessAgentSession
}): AgentTUIAgent {
  return {
    version: "agent-v1",
    id: agent.id,
    tools: agent.tools,
    generate: (request) => agent.generate({ ...request, session }),
    stream: (request) => agent.stream({ ...request, session }),
  }
}

function requireEnv(name: string, hint: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name}. ${hint}`)
  return value
}

const envFile = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  ".env.local"
)
if (existsSync(envFile)) process.loadEnvFile(envFile)

const oauthToken = requireEnv(
  "CLAUDE_CODE_OAUTH_TOKEN",
  "Generate one with `claude setup-token` and add it to .env.local."
)
requireEnv(
  "VERCEL_OIDC_TOKEN",
  "Run `vercel env pull .env.local` to refresh it."
)

const agent = createTriageAgent(oauthToken)

console.log("Starting sandbox and Claude Code bridge…")
const session = await agent.createSession()

try {
  await runAgentTUI({
    title: "DHIS2 Triage (Claude Code)",
    agent: createTUIAgent({ agent, session }),
    tools: "auto-collapsed",
    reasoning: "collapsed",
  })
} finally {
  await session.destroy()
}
