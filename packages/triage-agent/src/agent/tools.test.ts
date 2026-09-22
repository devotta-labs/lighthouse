import assert from "node:assert/strict";
import test from "node:test";

import type { Experimental_SandboxSession } from "ai";

import type { TriageResult, TriageRunSink } from "./tools.ts";
import { createTriageTools } from "./tools.ts";

const RESULT_PATH = "/tmp/triage-result.json";

const VALID_RESULT: TriageResult = {
  checks: [
    {
      apps: [],
      details:
        "### Observed\n\nThe API returned `200`.\n\n### Environment\n\n| component | version |\n| --- | --- |\n| DHIS2 | 2.44 |",
      dhis2Version: "2.44 (dev)",
      verdict: "notReproduced",
    },
  ],
  overallVerdict: "notReproducible",
  summary:
    "**The issue did not reproduce.**\n\nThe check passed.\n\n### Steps to reproduce\n\n1. Send the request.",
};

const createSink = (
  onResult: (result: TriageResult) => void
): TriageRunSink => ({
  async reportFailure() {},
  async reportHarnessFeedback() {},
  async reportResult(result) {
    onResult(result);
  },
  async uploadArtifact() {
    return "artifact-id";
  },
});

const createSandbox = (
  readBinaryFile: Experimental_SandboxSession["readBinaryFile"]
): Experimental_SandboxSession =>
  // SAFETY: This isolated SDK fixture is used only through the methods supplied below; no real session is created.
  ({
    description: "Test sandbox",
    readBinaryFile,
  }) as Experimental_SandboxSession;

const executionOptions = (sandbox?: Experimental_SandboxSession) => ({
  context: {},
  experimental_sandbox: sandbox,
  messages: [],
  toolCallId: "report-result-test",
});

test("report_result reads and validates a sandbox file before recording it", async () => {
  const events: string[] = [];
  let recordedResult: TriageResult | undefined;

  const sandbox = createSandbox(async ({ path }) => {
    assert.equal(path, RESULT_PATH);
    events.push("file-read");

    return Buffer.from(JSON.stringify(VALID_RESULT));
  });

  const reportResultTool = createTriageTools(
    createSink((result) => {
      events.push("result-recorded");
      recordedResult = result;
    })
  ).report_result;

  assert.ok(reportResultTool.execute);

  const output = await reportResultTool.execute(
    { path: RESULT_PATH },
    executionOptions(sandbox)
  );

  assert.deepEqual(events, ["file-read", "result-recorded"]);
  assert.deepEqual(recordedResult, VALID_RESULT);
  assert.deepEqual(output, { recorded: true });
});

test("report_result fails safely without a sandbox session", async () => {
  let reportCount = 0;

  const reportResultTool = createTriageTools(
    createSink(() => {
      reportCount += 1;
    })
  ).report_result;

  assert.ok(reportResultTool.execute);
  await assert.rejects(
    Promise.resolve(
      reportResultTool.execute({ path: RESULT_PATH }, executionOptions())
    ),
    /requires an active sandbox session/u
  );
  assert.equal(reportCount, 0);
});

test("report_result does not record a missing or invalid result file", async () => {
  let reportCount = 0;

  const sink = createSink(() => {
    reportCount += 1;
  });

  for (const [content, expectedError] of [
    [null, /not found or empty/u],
    [Buffer.from("not JSON"), /not valid UTF-8 JSON/u],
    [Buffer.from('{"overallVerdict":"reproduced"}'), /required schema/u],
  ] as const) {
    const reportResultTool = createTriageTools(sink).report_result;
    assert.ok(reportResultTool.execute);
    await assert.rejects(
      Promise.resolve(
        reportResultTool.execute(
          { path: RESULT_PATH },
          executionOptions(createSandbox(async () => content))
        )
      ),
      expectedError
    );
  }

  assert.equal(reportCount, 0);
});
