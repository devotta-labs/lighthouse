#!/bin/sh
set -eu

node - <<'NODE'
const fs = require("node:fs")
const run = JSON.parse(fs.readFileSync("/app/run.json", "utf8"))
const completed = run.runStatus === "succeeded" && run.result != null
fs.mkdirSync("/logs/verifier", { recursive: true })
fs.writeFileSync(
  "/logs/verifier/reward.json",
  JSON.stringify({ reward: completed ? 1 : 0, workflow_completed: completed ? 1 : 0 })
)
if (!completed) process.exitCode = 1
NODE
