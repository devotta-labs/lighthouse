import { existsSync } from "node:fs"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { readUIMessageStream } from "ai"

import type { TriageUIMessage } from "../src/agent/triage-agent.ts"
import {
  EXECUTION_HARNESS_PROVIDERS,
  type ExecutionHarnessProvider,
} from "../src/harness/index.ts"
import { buildTriagePrompt, fetchIssue } from "../src/jira/client.ts"
import { createConvexClient } from "../src/runs/convex-run.ts"
import {
  resolveAppUrl,
  startWorkflowRun,
  tailWorkflowRun,
  triageRunUrl,
  type TriageUIMessageChunk,
} from "../src/runs/workflow-client.ts"
import { compareEvaluation, type DatasetCase } from "./comparison.ts"

const POLL_INTERVAL_MS = 5_000
const POLL_TIMEOUT_MS = 15 * 60_000

const evalsDir = dirname(fileURLToPath(import.meta.url))
const packageDir = join(evalsDir, "..")

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function loadDatasetCase(jiraKey: string): Promise<DatasetCase | null> {
  const dataset = JSON.parse(
    await readFile(join(evalsDir, "dataset.json"), "utf8")
  ) as { cases: DatasetCase[] }
  return dataset.cases.find((entry) => entry.jiraKey === jiraKey) ?? null
}

const jiraKey = process.argv[2]
const harness = process.argv[3] ?? "claude-code"
if (
  !jiraKey ||
  !/^DHIS2-\d+$/.test(jiraKey) ||
  !EXECUTION_HARNESS_PROVIDERS.includes(harness as ExecutionHarnessProvider)
) {
  console.error("Usage: tsx evals/run-case.ts DHIS2-XXXXX [claude-code|codex]")
  process.exit(1)
}

const envFile = join(packageDir, ".env.local")
if (existsSync(envFile)) process.loadEnvFile(envFile)

const appUrl = resolveAppUrl()
const convexUrl = process.env.CONVEX_URL ?? "http://127.0.0.1:3210"

const issue = await fetchIssue(jiraKey)
const prompt = buildTriagePrompt(issue)

const startedAt = Date.now()

let started
try {
  started = await startWorkflowRun({
    appUrl,
    jiraKey,
    harness: harness as ExecutionHarnessProvider,
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}

const runId = started.convexRunId as Id<"triageRuns">
const client = createConvexClient(convexUrl)
console.log(
  `run ${runId}, workflow ${started.workflowRunId} — ${triageRunUrl(appUrl, runId)}`
)

const messages = new Map<string, TriageUIMessage>()

function preview(value: unknown, limit: number): string {
  const serialized =
    typeof value === "string" ? value : (JSON.stringify(value) ?? String(value))
  return serialized.length > limit
    ? `${serialized.slice(0, limit)}…`
    : serialized
}

function logChunk(chunk: TriageUIMessageChunk) {
  switch (chunk.type) {
    case "text-delta":
      process.stdout.write(chunk.delta)
      return
    case "tool-input-available":
      console.log(
        `\n[tool-call] ${chunk.toolName} ${preview(chunk.input, 400)}`
      )
      return
    case "tool-input-error":
      console.log(
        `\n[tool-error] ${chunk.toolName}: ${preview(chunk.errorText, 400)}`
      )
      return
    case "tool-output-error":
      console.log(
        `\n[tool-error] ${chunk.toolCallId}: ${preview(chunk.errorText, 400)}`
      )
      return
    case "error":
      console.log(`\n[stream-error] ${preview(chunk.errorText, 800)}`)
      return
    case "abort":
      console.log(`\n[stream-error] aborted: ${chunk.reason ?? "unknown"}`)
      return
    default:
      return
  }
}

try {
  const stream = await tailWorkflowRun({
    appUrl,
    workflowRunId: started.workflowRunId,
  })
  const logged = stream.pipeThrough(
    new TransformStream<TriageUIMessageChunk, TriageUIMessageChunk>({
      transform(chunk, controller) {
        logChunk(chunk)
        controller.enqueue(chunk)
      },
    })
  )
  for await (const message of readUIMessageStream<TriageUIMessage>({
    stream: logged,
  })) {
    messages.set(message.id, message)
  }
} catch (error) {
  console.error("\nStreaming the run failed:", error)
}

const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1)
console.log(`\n\nStream ended after ${minutes} min. Waiting on Convex…`)

const deadline = Date.now() + POLL_TIMEOUT_MS
let run = await client.query(api.runs.get, { runId })
while (run?.status === "running" && Date.now() < deadline) {
  await delay(POLL_INTERVAL_MS)
  run = await client.query(api.runs.get, { runId })
}
const artifacts = await client.query(api.runs.artifactsForRun, { runId })

console.log(`run status: ${run?.status}`)
console.log("result:", JSON.stringify(run?.result, null, 2))
console.log(
  "artifacts:",
  artifacts.map((artifact) => `${artifact.displayName} (${artifact.fileType})`)
)

const expected = await loadDatasetCase(jiraKey)
const transcript = [...messages.values()]
let comparison: ReturnType<typeof compareEvaluation> | null = null
if (expected && run?.result) {
  comparison = compareEvaluation(expected, run.result, artifacts, transcript)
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
      appUrl,
      workflowRunId: started.workflowRunId,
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
