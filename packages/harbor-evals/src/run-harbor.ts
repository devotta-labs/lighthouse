import { spawn } from "node:child_process"

import { packageDir } from "./dataset.ts"

const jiraKey = process.argv[2]
if (jiraKey && !/^DHIS2-\d+$/.test(jiraKey)) {
  throw new Error("Usage: pnpm eval:case DHIS2-XXXXX")
}

const provider = process.env.TRIAGE_HARNESS_PROVIDER?.trim() || "claude-code"
if (provider !== "claude-code" && provider !== "codex") {
  throw new Error(
    `Unsupported TRIAGE_HARNESS_PROVIDER ${JSON.stringify(provider)}`
  )
}
const configuredModel = process.env.TRIAGE_HARNESS_MODEL?.trim()
const harborModelLabel =
  configuredModel ||
  (provider === "codex"
    ? "openai/codex-cli-subscription"
    : "anthropic/claude-opus-5")
const taskFilter = jiraKey ? ["--include-task-name", jiraKey.toLowerCase()] : []

const child = spawn(
  "uv",
  [
    "run",
    "harbor",
    "run",
    "-p",
    "tasks",
    "-a",
    "harbor_adapter.agent:TriageWorkflowAgent",
    "-m",
    harborModelLabel,
    "--verifier",
    "harbor_adapter.verifier:TriageVerifier",
    ...taskFilter,
    "--n-concurrent",
    "1",
    "--jobs-dir",
    "jobs",
    "--yes",
  ],
  { cwd: packageDir, env: process.env, stdio: "inherit" }
)

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal)
  } else {
    process.exitCode = code ?? 1
  }
})
