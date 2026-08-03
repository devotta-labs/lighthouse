import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { resolveExecutionHarnessIdentity } from "@workspace/triage-agent";

import { buildGraders } from "./build-graders.ts";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = join(packageDir, "../triage-agent/.env.local");
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const args = process.argv.slice(2);
const replayIndex = args.indexOf("--replay-run");
const replayRun = replayIndex >= 0 ? args.splice(replayIndex, 2)[1] : undefined;
const [jiraKey] = args;
if (
  (jiraKey && !/^DHIS2-\d+$/.test(jiraKey)) ||
  args.length > 1 ||
  (replayIndex >= 0 && !replayRun) ||
  (replayRun && !jiraKey)
) {
  throw new Error(
    "Usage: pnpm eval:case DHIS2-XXXXX [--replay-run <run.json>]"
  );
}

const provider = process.env.TRIAGE_HARNESS_PROVIDER?.trim() || "claude-code";
if (provider !== "claude-code" && provider !== "codex") {
  throw new Error(
    `Unsupported TRIAGE_HARNESS_PROVIDER ${JSON.stringify(provider)}`
  );
}
const identity = resolveExecutionHarnessIdentity(provider);
const harborModel = `${provider === "claude-code" ? "anthropic" : "openai"}/${identity.model}`;
const concurrency = process.env.HARBOR_N_CONCURRENT?.trim() || "1";
if (!/^[1-9]\d*$/.test(concurrency)) {
  throw new Error(
    `HARBOR_N_CONCURRENT must be a positive integer, got ${JSON.stringify(concurrency)}`
  );
}
const taskLimit = process.env.HARBOR_N_TASKS?.trim();
if (taskLimit && !/^[1-9]\d*$/.test(taskLimit)) {
  throw new Error(
    `HARBOR_N_TASKS must be a positive integer, got ${JSON.stringify(taskLimit)}`
  );
}
const jobArguments = [
  "-p",
  "triage",
  "-a",
  "harbor_adapter.agent:TriageWorkflowAgent",
  "-e",
  "harbor_adapter.environment:VercelSandboxEnvironment",
  ...(jiraKey
    ? [
        "--include-task-name",
        jiraKey.toLowerCase(),
        ...(replayRun
          ? [
              "--agent-kwarg",
              `replay_run_path=${resolve(replayRun)}`,
              "--job-name",
              `regrade-${jiraKey.toLowerCase()}-${Date.now()}`,
            ]
          : []),
      ]
    : []),
  ...(taskLimit ? ["--n-tasks", taskLimit] : []),
];

await buildGraders();

const child = spawn(
  "uv",
  [
    "run",
    "harbor",
    "run",
    ...jobArguments,
    "--model",
    harborModel,
    "--n-concurrent",
    concurrency,
    "--yes",
  ],
  { cwd: packageDir, env: process.env, stdio: "inherit" }
);

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
  } else {
    process.exitCode = code ?? 1;
  }
});
