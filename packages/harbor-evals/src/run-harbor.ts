import { spawn } from "node:child_process"

import { packageDir } from "./dataset.ts"

const jiraKey = process.argv[2]
if (!jiraKey || !/^DHIS2-\d+$/.test(jiraKey)) {
  throw new Error("Usage: pnpm eval:case DHIS2-XXXXX")
}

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
    "anthropic/claude-opus-5",
    "--verifier",
    "harbor_adapter.verifier:TriageVerifier",
    "--include-task-name",
    jiraKey.toLowerCase(),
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
