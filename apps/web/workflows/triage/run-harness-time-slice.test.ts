import assert from "node:assert/strict";
import test from "node:test";

import type { HarnessV1ContinueTurnState } from "@ai-sdk/harness";
import type { HarnessAgentSession } from "@ai-sdk/harness/agent";
import {
  createHarnessWorkflowState,
  type HarnessWorkflowAgent,
  type HarnessWorkflowChunk,
  type HarnessWorkflowStreamResult,
} from "@ai-sdk/workflow-harness";

import {
  runHarnessTimeSlice,
  toWorkflowUsageSummary,
} from "./run-harness-time-slice.ts";

const continueFrom: HarnessV1ContinueTurnState = {
  data: { cursor: "slice-1" },
  harnessId: "test-harness",
  specificationVersion: "harness-v1",
  type: "continue-turn",
};

function streamResult(
  usage: unknown,
  chunks: HarnessWorkflowChunk[] = [{ type: "start" }, { type: "finish" }]
): HarnessWorkflowStreamResult {
  return {
    finishReason: Promise.resolve({ unified: "stop" }),
    totalUsage: Promise.resolve(usage),
    toUIMessageStream: () =>
      new ReadableStream<HarnessWorkflowChunk>({
        start(controller) {
          for (const chunk of chunks) {
            controller.enqueue(chunk);
          }
          controller.close();
        },
      }),
  };
}

function session({
  unfinished,
  onDestroy,
}: {
  unfinished: boolean;
  onDestroy: () => void;
}): HarnessAgentSession {
  return {
    destroy: async () => onDestroy(),
    hasUnfinishedTurn: () => unfinished,
    suspendTurn: async () => continueFrom,
  } as unknown as HarnessAgentSession;
}

test("continues an unfinished turn across time slices and destroys it on finish", async () => {
  let destroyed = 0;
  let streamed = 0;
  let continued = 0;
  const createOptions: unknown[] = [];
  const sessions = [
    session({
      onDestroy: () => {
        destroyed += 1;
      },
      unfinished: true,
    }),
    session({
      onDestroy: () => {
        destroyed += 1;
      },
      unfinished: false,
    }),
  ];
  const agent: HarnessWorkflowAgent = {
    continueStream: async () => {
      continued += 1;
      return streamResult({ inputTokens: 120, outputTokens: 30 });
    },
    createSession: async (options) => {
      createOptions.push(options);
      const nextSession = sessions.at(createOptions.length - 1);
      assert.ok(nextSession);
      return nextSession;
    },
    stream: async () => {
      streamed += 1;
      return streamResult({ inputTokens: 20, outputTokens: 5 });
    },
  };
  const chunks: HarnessWorkflowChunk[] = [];
  let closed = 0;
  const writable = new WritableStream<HarnessWorkflowChunk>({
    close: () => {
      closed += 1;
    },
    write: (chunk) => {
      chunks.push(chunk);
    },
  });

  let state = createHarnessWorkflowState({
    prompt: "triage this issue",
    sessionId: "triage-1",
  });
  state = await runHarnessTimeSlice({
    agent,
    destroyOnFinish: true,
    state,
    writable,
  });

  assert.equal(state.status, "ready_for_next_step");
  assert.deepEqual(state.continueFrom, continueFrom);
  assert.equal(destroyed, 0);
  assert.equal(closed, 0);

  state = await runHarnessTimeSlice({
    agent,
    destroyOnFinish: true,
    state,
    writable,
  });

  assert.equal(state.status, "finished");
  assert.deepEqual(state.finalResult?.usage, {
    inputTokens: 120,
    outputTokens: 30,
  });
  assert.equal(state.resumeFrom, undefined);
  assert.equal(streamed, 1);
  assert.equal(continued, 1);
  assert.equal(destroyed, 1);
  assert.equal(closed, 1);
  assert.deepEqual(
    chunks.map((chunk) => chunk.type),
    ["start", "finish"]
  );
  assert.deepEqual(createOptions, [
    { sessionId: "triage-1" },
    { continueFrom, sessionId: "triage-1" },
  ]);
});

test("defers to native workflow usage when the upstream runner reports it", async () => {
  let nativeUsageReports = 0;
  let destroyed = 0;
  const agent: HarnessWorkflowAgent = {
    continueStream: async () => assert.fail("turn should not continue"),
    createSession: async () =>
      session({
        onDestroy: () => {
          destroyed += 1;
        },
        unfinished: false,
      }),
    stream: async () =>
      streamResult({
        inputTokens: { total: 7 },
        outputTokens: { total: 2 },
      }),
  };

  const state = await runHarnessTimeSlice({
    agent,
    destroyOnFinish: true,
    onNativeUsage: () => {
      nativeUsageReports += 1;
    },
    state: createHarnessWorkflowState({
      prompt: "triage this issue",
      sessionId: "triage-2",
    }),
    writable: new WritableStream(),
  });

  assert.deepEqual(state.finalResult?.usage, {
    inputTokens: 7,
    outputTokens: 2,
  });
  assert.equal(nativeUsageReports, 1);
  assert.equal(destroyed, 1);
});

test("preserves the underlying harness stream error", async () => {
  const agent: HarnessWorkflowAgent = {
    continueStream: async () => assert.fail("turn should not continue"),
    createSession: async () =>
      session({
        onDestroy: () => {},
        unfinished: false,
      }),
    stream: async () =>
      streamResult(undefined, [
        { type: "start" },
        {
          errorText: "Selected model is at capacity. Please try again.",
          type: "error",
        },
        { type: "finish" },
      ]),
  };

  const state = await runHarnessTimeSlice({
    agent,
    destroyOnFinish: true,
    state: createHarnessWorkflowState({
      prompt: "upgrade this database",
      sessionId: "workbench-1",
    }),
    writable: new WritableStream(),
  });

  assert.equal(state.status, "failed");
  assert.equal(state.error, "Selected model is at capacity. Please try again.");
});

test("normalizes finite flat AI SDK usage only", () => {
  assert.deepEqual(
    toWorkflowUsageSummary({ inputTokens: 12, outputTokens: 3 }),
    { inputTokens: 12, outputTokens: 3 }
  );
  assert.equal(
    toWorkflowUsageSummary({
      inputTokens: { total: 12 },
      outputTokens: { total: 3 },
    }),
    undefined
  );
  assert.equal(
    toWorkflowUsageSummary({ inputTokens: Number.POSITIVE_INFINITY }),
    undefined
  );
});
