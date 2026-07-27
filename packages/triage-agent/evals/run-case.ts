import { existsSync } from "node:fs"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { api } from "@workspace/backend/convex/_generated/api"

import { createTriageAgent } from "../src/agent.ts"
import {
  createConvexClient,
  createConvexRunSink,
  createRun,
} from "../src/convex-run.ts"
import {
  buildTriagePrompt,
  fetchIssue,
  ticketFields,
  ticketSnapshot,
} from "../src/jira.ts"
import { createTriageTools } from "../src/tools.ts"

const VERSION_LINES = ["2.44", "2.43", "2.42", "2.41"] as const

const evalsDir = dirname(fileURLToPath(import.meta.url))
const packageDir = join(evalsDir, "..")

type DatasetCheck = {
  dhis2Version: string
  verdict: string
  verdictSource: string
}

type DatasetCase = {
  jiraKey: string
  summary: string
  expectedResult: {
    overallVerdict: string
    checks: DatasetCheck[]
  }
  expectedArtifacts: Array<{
    displayName: string
    fileType: string
    required?: boolean
  }>
}

function requireEnv(name: string, hint: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name}. ${hint}`)
  return value
}

function versionLine(version: string): string | undefined {
  return VERSION_LINES.find((line) => version.startsWith(line))
}

async function loadDatasetCase(jiraKey: string): Promise<DatasetCase | null> {
  const dataset = JSON.parse(
    await readFile(join(evalsDir, "dataset.json"), "utf8")
  ) as { cases: DatasetCase[] }
  return dataset.cases.find((entry) => entry.jiraKey === jiraKey) ?? null
}

function compare(
  expected: DatasetCase,
  result: {
    overallVerdict: string
    checks: Array<{ dhis2Version: string; verdict: string }>
  },
  artifacts: Array<{ fileType: string }>
) {
  const rows: string[] = []
  let hardMismatches = 0

  const overallMatch =
    result.overallVerdict === expected.expectedResult.overallVerdict
  if (!overallMatch) hardMismatches += 1
  rows.push(
    `overall: expected ${expected.expectedResult.overallVerdict}, got ${result.overallVerdict} ${overallMatch ? "✓" : "✗"}`
  )

  for (const expectedCheck of expected.expectedResult.checks) {
    const line = versionLine(expectedCheck.dhis2Version)
    const actual = result.checks.find(
      (check) => versionLine(check.dhis2Version) === line
    )
    const strict = expectedCheck.verdictSource === "jiraComment"
    if (!actual) {
      if (strict) hardMismatches += 1
      rows.push(
        `${line}: expected ${expectedCheck.verdict} (${expectedCheck.verdictSource}), no check reported ${strict ? "✗" : "–"}`
      )
      continue
    }
    const match = actual.verdict === expectedCheck.verdict
    if (!match && strict) hardMismatches += 1
    rows.push(
      `${line}: expected ${expectedCheck.verdict} (${expectedCheck.verdictSource}), got ${actual.verdict} ${match ? "✓" : strict ? "✗" : "– (informational)"}`
    )
  }

  const requiresVideo = expected.expectedArtifacts.some(
    (artifact) => artifact.required && artifact.fileType.startsWith("video/")
  )
  if (requiresVideo && result.overallVerdict === "reproduced") {
    const hasVideo = artifacts.some((artifact) =>
      artifact.fileType.startsWith("video/")
    )
    if (!hasVideo) hardMismatches += 1
    rows.push(`recording artifact: ${hasVideo ? "present ✓" : "missing ✗"}`)
  }

  return { rows, hardMismatches }
}

const jiraKey = process.argv[2]
if (!jiraKey || !/^DHIS2-\d+$/.test(jiraKey)) {
  console.error(
    "Usage: tsx evals/run-case.ts DHIS2-XXXXX [--effort low|medium|high]"
  )
  process.exit(1)
}
const effortFlag = process.argv.indexOf("--effort")
const effortLevel =
  effortFlag > -1
    ? (process.argv[effortFlag + 1] as "low" | "medium" | "high")
    : "medium"

const envFile = join(packageDir, ".env.local")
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
const prompt = buildTriagePrompt(issue)

const client = createConvexClient(convexUrl)
const { ticketId, runId } = await createRun(
  client,
  ticketFields(issue),
  ticketSnapshot(issue)
)
console.log(`ticket ${ticketId}, run ${runId} (effort: ${effortLevel})`)

const sink = createConvexRunSink(client, runId)
const agent = createTriageAgent({
  oauthToken,
  tools: createTriageTools(sink),
  effortLevel,
})

const transcript: Array<Record<string, unknown>> = []
const startedAt = Date.now()

console.log("Creating sandbox session…")
const session = await agent.createSession()

try {
  const stream = await agent.stream({ prompt, session })
  for await (const part of stream.fullStream) {
    if (part.type === "text-delta") {
      process.stdout.write(part.text)
    } else if (part.type === "tool-call") {
      const input = JSON.stringify(part.input)
      console.log(
        `\n[tool-call] ${part.toolName} ${input.length > 400 ? input.slice(0, 400) + "…" : input}`
      )
      transcript.push({
        type: "tool-call",
        tool: part.toolName,
        input: part.input,
      })
    } else if (part.type === "tool-error") {
      console.log(
        `\n[tool-error] ${part.toolName}: ${String(part.error).slice(0, 400)}`
      )
      transcript.push({
        type: "tool-error",
        tool: part.toolName,
        error: String(part.error),
      })
    } else if (part.type === "error") {
      console.log(`\n[stream-error] ${String(part.error).slice(0, 800)}`)
      transcript.push({ type: "error", error: String(part.error) })
    }
  }
  const finalText = await stream.text
  transcript.push({ type: "final-text", text: finalText })
} catch (error) {
  console.error("\nAgent run failed:", error)
  await sink.reportFailure(String(error))
} finally {
  await session.destroy()
}

const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1)
console.log(`\n\nRun finished in ${minutes} min. Fetching result from Convex…`)

const run = await client.query(api.runs.get, { runId })
const artifacts = await client.query(api.runs.artifactsForRun, { runId })

console.log(`run status: ${run?.status}`)
console.log("result:", JSON.stringify(run?.result, null, 2))
console.log(
  "artifacts:",
  artifacts.map((artifact) => `${artifact.displayName} (${artifact.fileType})`)
)

const expected = await loadDatasetCase(jiraKey)
let comparison: ReturnType<typeof compare> | null = null
if (expected && run?.result) {
  comparison = compare(expected, run.result, artifacts)
  console.log("\n=== Comparison vs dataset ===")
  for (const row of comparison.rows) console.log(row)
  console.log(
    comparison.hardMismatches === 0
      ? "PASS (no hard mismatches)"
      : `FAIL (${comparison.hardMismatches} hard mismatches)`
  )
} else if (!run?.result) {
  console.log("\nNo result reported — run did not complete.")
}

const outDir = join(evalsDir, "runs")
await mkdir(outDir, { recursive: true })
const outFile = join(outDir, `${jiraKey}-${startedAt}.json`)
await writeFile(
  outFile,
  JSON.stringify(
    {
      jiraKey,
      effortLevel,
      startedAt,
      minutes: Number(minutes),
      prompt,
      runStatus: run?.status,
      result: run?.result ?? null,
      error: run?.error ?? null,
      artifacts,
      comparison,
      transcript,
    },
    null,
    2
  )
)
console.log(`\nSaved ${outFile}`)
