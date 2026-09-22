import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import nodePath from "node:path";
import { setTimeout as delay } from "node:timers/promises";

import { executionHarnessProviderSchema } from "@workspace/backend/triage-schemas";
import type {
  TriageUIMessage,
  TriageUIMessageChunk,
} from "@workspace/triage-agent";
import {
  buildTriagePrompt,
  fetchIssue,
  fetchTriageRunRecord,
  fetchWorkflowRunResult,
  resolveAppUrl,
  resolveExecutionHarnessIdentity,
  startWorkflowRun,
  tailWorkflowRun,
  triageRunUrl,
} from "@workspace/triage-agent";
import { readUIMessageStream } from "ai";

import { workflowRunRecordSchema } from "./run-record.ts";
/* eslint-disable no-await-in-loop -- Stream reads, polling, and state transitions must complete in order before the next iteration. */

const isText = (value: ToolInput | string): value is string =>
  typeof value === "string";

const { dirname, join, resolve } = nodePath;

const POLL_INTERVAL_MS = 5000;

const POLL_TIMEOUT_MS = 15 * 60_000;

const packageDir = join(import.meta.dirname, "..");

const args = process.argv.slice(2);

const takeOption = (name: string): TakeOptionResult => {
  const index = args.indexOf(name);
  const value = index === -1 ? undefined : args[index + 1];

  if (index !== -1) {
    args.splice(index, 2);
  }

  return { present: index !== -1, value };
};

const output = takeOption("--output");

const sandbox = takeOption("--sandbox-name");

const [jiraKey, rawHarness = "claude-code"] = args;

const parsedHarness = executionHarnessProviderSchema.safeParse(rawHarness);

if (
  !(
    jiraKey &&
    /^DHIS2-\d+$/u.test(jiraKey) &&
    output.present &&
    output.value
  ) ||
  (sandbox.present && !sandbox.value) ||
  args.length > 2 ||
  !parsedHarness.success
) {
  console.error(
    "Usage: tsx src/execute-case.ts DHIS2-XXXXX " +
      "[claude-code|codex] --output <run.json> " +
      "[--sandbox-name <name>]"
  );
  process.exit(1);
}

const harness = parsedHarness.data;

const envFile = join(packageDir, "../triage-agent/.env.local");

if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

const appUrl = resolveAppUrl();

const harborApiKey = process.env.TRIAGE_HARBOR_API_KEY;

if (!harborApiKey) {
  throw new Error("TRIAGE_HARBOR_API_KEY is required to run Harbor triage");
}

const executionHarness = resolveExecutionHarnessIdentity(harness);

const issue = await fetchIssue(jiraKey);

const prompt = buildTriagePrompt(issue);

const startedAt = Date.now();

let started: Awaited<ReturnType<typeof startWorkflowRun>>;

try {
  started = await startWorkflowRun({
    apiKey: harborApiKey,
    appUrl,
    harness,
    jiraKey,
    sandboxName: sandbox.value,
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

const runId = started.convexRunId;

console.log(
  `run ${runId}, workflow ${started.workflowRunId} — ${triageRunUrl(appUrl, jiraKey, runId)}`
);

const messages = new Map<string, TriageUIMessage>();

type ToolInput = Extract<
  TriageUIMessageChunk,
  { type: "tool-input-available" }
>["input"];

const preview = (value: ToolInput | string, limit: number): string => {
  const serialized = isText(value)
    ? value
    : (JSON.stringify(value) ?? String(value));

  return serialized.length > limit
    ? `${serialized.slice(0, limit)}…`
    : serialized;
};

const logChunk = (chunk: TriageUIMessageChunk) => {
  switch (chunk.type) {
    case "text-delta": {
      process.stdout.write(chunk.delta);

      return;
    }

    case "tool-input-available": {
      console.log(
        `\n[tool-call] ${chunk.toolName} ${preview(chunk.input, 400)}`
      );

      return;
    }

    case "tool-input-error": {
      console.log(
        `\n[tool-error] ${chunk.toolName}: ${preview(chunk.errorText, 400)}`
      );

      return;
    }

    case "tool-output-error": {
      console.log(
        `\n[tool-error] ${chunk.toolCallId}: ${preview(chunk.errorText, 400)}`
      );

      return;
    }

    case "error": {
      console.log(`\n[stream-error] ${preview(chunk.errorText, 800)}`);

      return;
    }

    case "abort": {
      console.log(`\n[stream-error] aborted: ${chunk.reason ?? "unknown"}`);
      break;
    }

    default: {
      break;
    }
  }
};

try {
  const stream = await tailWorkflowRun({
    apiKey: harborApiKey,
    appUrl,
    workflowRunId: started.workflowRunId,
  });

  const logged = stream.pipeThrough(
    new TransformStream<TriageUIMessageChunk, TriageUIMessageChunk>({
      transform(chunk, controller) {
        logChunk(chunk);
        controller.enqueue(chunk);
      },
    })
  );

  for await (const message of readUIMessageStream<TriageUIMessage>({
    stream: logged,
  })) {
    messages.set(message.id, message);
  }
} catch (error) {
  console.error("\nStreaming the run failed:", error);
}

const minutes = ((Date.now() - startedAt) / 60_000).toFixed(1);

console.log(
  `\n\nStream ended after ${minutes} min. Waiting on the run record…`
);

const deadline = Date.now() + POLL_TIMEOUT_MS;

let record = await fetchTriageRunRecord({
  apiKey: harborApiKey,
  appUrl,
  convexRunId: runId,
});

while (
  (record.run.status === "queued" || record.run.status === "running") &&
  Date.now() < deadline
) {
  await delay(POLL_INTERVAL_MS);
  record = await fetchTriageRunRecord({
    apiKey: harborApiKey,
    appUrl,
    convexRunId: runId,
  });
}

const { run, artifacts } = record;

const workflowResult = await (async () => {
  try {
    return await fetchWorkflowRunResult({
      apiKey: harborApiKey,
      appUrl,
      workflowRunId: started.workflowRunId,
    });
  } catch (error) {
    console.error(
      "Reading final workflow metrics failed:",
      error instanceof Error ? error.message : String(error)
    );

    return null;
  }
})();

console.log(`run status: ${run?.status}`);

console.log("result:", JSON.stringify(run?.result, null, 2));

console.log(
  "artifacts:",
  artifacts.map((artifact) => `${artifact.displayName} (${artifact.fileType})`)
);

const transcript = [...messages.values()];

const outFile = resolve(output.value);

await mkdir(dirname(outFile), { recursive: true });

const runRecord = workflowRunRecordSchema.parse({
  appUrl,
  artifacts,
  error: run?.error ?? null,
  executionHarness,
  jiraKey,
  minutes: Number(minutes),
  prompt,
  result: run?.result ?? null,
  runStatus: run?.status,
  sandboxName: sandbox.value,
  startedAt,
  transcript,
  workflowResult,
  workflowRunId: started.workflowRunId,
});

await writeFile(outFile, JSON.stringify(runRecord, null, 2));

console.log(`\nSaved ${outFile}`);

interface TakeOptionResult {
  present: boolean;
  value: string | undefined;
}
