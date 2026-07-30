import { existsSync } from "node:fs"
import { mkdir, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import {
  buildTriagePrompt,
  EXECUTION_HARNESS_PROVIDERS,
  fetchIssue,
  fetchTriageRunRecord,
  fetchWorkflowRunResult,
  resolveAppUrl,
  resolveExecutionHarnessIdentity,
  startWorkflowRun,
  tailWorkflowRun,
  triageRunUrl,
  type ExecutionHarnessProvider,
  type TriageUIMessage,
  type TriageUIMessageChunk,
} from "@workspace/triage-agent"
import { readUIMessageStream } from "ai"

import { workflowRunRecordSchema } from "./run-record.ts"

const POLL_INTERVAL_MS = 5_000
const POLL_TIMEOUT_MS = 15 * 60_000

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..")

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

const args = process.argv.slice(2)
function takeOption(name: string): {
  present: boolean
  value: string | undefined
} {
  const index = args.indexOf(name)
  const value = index >= 0 ? args[index + 1] : undefined
  if (index >= 0) args.splice(index, 2)
  return { present: index >= 0, value }
}

const output = takeOption("--output")
const sandbox = takeOption("--sandbox-name")

const [jiraKey, harness = "claude-code"] = args
if (
  !jiraKey ||
  !/^DHIS2-\d+$/.test(jiraKey) ||
  !output.present ||
  !output.value ||
  (sandbox.present && !sandbox.value) ||
  args.length > 2 ||
  !EXECUTION_HARNESS_PROVIDERS.includes(harness as ExecutionHarnessProvider)
) {
  console.error(
    "Usage: tsx src/execute-case.ts DHIS2-XXXXX " +
      "[claude-code|codex] --output <run.json> " +
      "[--sandbox-name <name>]"
  )
  process.exit(1)
}

const envFile = join(packageDir, "../triage-agent/.env.local")
if (existsSync(envFile)) process.loadEnvFile(envFile)

const appUrl = resolveAppUrl()
const harborApiKey = process.env.TRIAGE_HARBOR_API_KEY
if (!harborApiKey) {
  throw new Error("TRIAGE_HARBOR_API_KEY is required to run Harbor triage")
}
const executionHarness = resolveExecutionHarnessIdentity(
  harness as ExecutionHarnessProvider
)

const issue = await fetchIssue(jiraKey)
const prompt = buildTriagePrompt(issue)

const startedAt = Date.now()

let started
try {
  started = await startWorkflowRun({
    appUrl,
    jiraKey,
    harness: harness as ExecutionHarnessProvider,
    sandboxName: sandbox.value,
    apiKey: harborApiKey,
  })
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}

const runId = started.convexRunId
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
    apiKey: harborApiKey,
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
let record = await fetchTriageRunRecord({
  appUrl,
  convexRunId: runId,
  apiKey: harborApiKey,
})
while (
  (record.run.status === "queued" || record.run.status === "running") &&
  Date.now() < deadline
) {
  await delay(POLL_INTERVAL_MS)
  record = await fetchTriageRunRecord({
    appUrl,
    convexRunId: runId,
    apiKey: harborApiKey,
  })
}
const { run, artifacts } = record
const workflowResult = await fetchWorkflowRunResult({
  appUrl,
  workflowRunId: started.workflowRunId,
  apiKey: harborApiKey,
}).catch((error) => {
  console.error(
    "Reading final workflow metrics failed:",
    error instanceof Error ? error.message : String(error)
  )
  return null
})

console.log(`run status: ${run?.status}`)
console.log("result:", JSON.stringify(run?.result, null, 2))
console.log(
  "artifacts:",
  artifacts.map((artifact) => `${artifact.displayName} (${artifact.fileType})`)
)

const transcript = [...messages.values()]
const outFile = resolve(output.value)
await mkdir(dirname(outFile), { recursive: true })
const runRecord = workflowRunRecordSchema.parse({
  jiraKey,
  appUrl,
  workflowRunId: started.workflowRunId,
  workflowResult,
  executionHarness,
  sandboxName: sandbox.value,
  startedAt,
  minutes: Number(minutes),
  prompt,
  runStatus: run?.status,
  result: run?.result ?? null,
  error: run?.error ?? null,
  artifacts,
  transcript,
})
await writeFile(outFile, JSON.stringify(runRecord, null, 2))
console.log(`\nSaved ${outFile}`)
