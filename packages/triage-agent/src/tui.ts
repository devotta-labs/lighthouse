import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import type { HarnessAgentSession } from "@ai-sdk/harness/agent"
import { runAgentTUI, type AgentTUIAgent } from "@ai-sdk/tui"

import { createTriageAgent } from "./agent.ts"
import {
  createConvexClient,
  createConvexRunSink,
  createRun,
} from "./convex-run.ts"
import {
  buildTriagePrompt,
  fetchIssue,
  ticketFields,
  ticketSnapshot,
} from "./jira.ts"
import { createTriageTools } from "./tools.ts"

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

const jiraKey = process.argv[2]
if (!jiraKey || !/^DHIS2-\d+$/.test(jiraKey)) {
  console.error("Usage: tsx src/tui.ts DHIS2-XXXXX")
  process.exit(1)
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
const convexUrl = process.env.CONVEX_URL ?? "http://127.0.0.1:3210"

const issue = await fetchIssue(jiraKey)
const client = createConvexClient(convexUrl)
const { runId } = await createRun(
  client,
  ticketFields(issue),
  ticketSnapshot(issue)
)
console.log(`Loaded ${issue.key}: ${issue.fields.summary} (run ${runId})`)

const agent = createTriageAgent({
  oauthToken,
  tools: createTriageTools(createConvexRunSink(client, runId)),
  additionalInstructions: `## Your assigned ticket\n\n${buildTriagePrompt(issue)}`,
})

console.log("Starting sandbox and Claude Code bridge…")
const session = await agent.createSession()

try {
  await runAgentTUI({
    title: `DHIS2 Triage — ${issue.key}`,
    agent: createTUIAgent({ agent, session }),
    tools: "auto-collapsed",
    reasoning: "collapsed",
  })
} finally {
  await session.destroy()
}
