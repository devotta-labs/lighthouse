import assert from "node:assert/strict"
import test from "node:test"

import type { HarnessV1ContinueTurnState } from "@ai-sdk/harness"
import type { HarnessAgentSession } from "@ai-sdk/harness/agent"
import {
  createHarnessWorkflowState,
  type HarnessWorkflowAgent,
  type HarnessWorkflowChunk,
  type HarnessWorkflowStreamResult,
} from "@ai-sdk/workflow-harness"

import {
  runHarnessTimeSlice,
  toWorkflowUsageSummary,
} from "./run-harness-time-slice.ts"

const continueFrom: HarnessV1ContinueTurnState = {
  type: "continue-turn",
  harnessId: "test-harness",
  specificationVersion: "harness-v1",
  data: { cursor: "slice-1" },
}

function streamResult(usage: unknown): HarnessWorkflowStreamResult {
  return {
    finishReason: Promise.resolve({ unified: "stop" }),
    totalUsage: Promise.resolve(usage),
    toUIMessageStream: () =>
      new ReadableStream<HarnessWorkflowChunk>({
        start(controller) {
          controller.enqueue({ type: "start" })
          controller.enqueue({ type: "finish" })
          controller.close()
        },
      }),
  }
}

function session({
  unfinished,
  onDestroy,
}: {
  unfinished: boolean
  onDestroy: () => void
}): HarnessAgentSession {
  return {
    hasUnfinishedTurn: () => unfinished,
    suspendTurn: async () => continueFrom,
    destroy: async () => onDestroy(),
  } as unknown as HarnessAgentSession
}

test("continues an unfinished turn across time slices and destroys it on finish", async () => {
  let destroyed = 0
  let streamed = 0
  let continued = 0
  const createOptions: unknown[] = []
  const sessions = [
    session({ unfinished: true, onDestroy: () => destroyed++ }),
    session({ unfinished: false, onDestroy: () => destroyed++ }),
  ]
  const agent: HarnessWorkflowAgent = {
    createSession: async (options) => {
      createOptions.push(options)
      return sessions[createOptions.length - 1]!
    },
    stream: async () => {
      streamed++
      return streamResult({ inputTokens: 20, outputTokens: 5 })
    },
    continueStream: async () => {
      continued++
      return streamResult({ inputTokens: 120, outputTokens: 30 })
    },
  }
  const chunks: HarnessWorkflowChunk[] = []
  let closed = 0
  const writable = new WritableStream<HarnessWorkflowChunk>({
    write: (chunk) => {
      chunks.push(chunk)
    },
    close: () => {
      closed++
    },
  })

  let state = createHarnessWorkflowState({
    prompt: "triage this issue",
    sessionId: "triage-1",
  })
  state = await runHarnessTimeSlice({
    agent,
    state,
    destroyOnFinish: true,
    writable,
  })

  assert.equal(state.status, "ready_for_next_step")
  assert.deepEqual(state.continueFrom, continueFrom)
  assert.equal(destroyed, 0)
  assert.equal(closed, 0)

  state = await runHarnessTimeSlice({
    agent,
    state,
    destroyOnFinish: true,
    writable,
  })

  assert.equal(state.status, "finished")
  assert.deepEqual(state.finalResult?.usage, {
    inputTokens: 120,
    outputTokens: 30,
  })
  assert.equal(state.resumeFrom, undefined)
  assert.equal(streamed, 1)
  assert.equal(continued, 1)
  assert.equal(destroyed, 1)
  assert.equal(closed, 1)
  assert.deepEqual(
    chunks.map((chunk) => chunk.type),
    ["start", "finish"]
  )
  assert.deepEqual(createOptions, [
    { sessionId: "triage-1" },
    { sessionId: "triage-1", continueFrom },
  ])
})

test("defers to native workflow usage when the upstream runner reports it", async () => {
  let nativeUsageReports = 0
  let destroyed = 0
  const agent: HarnessWorkflowAgent = {
    createSession: async () =>
      session({ unfinished: false, onDestroy: () => destroyed++ }),
    stream: async () =>
      streamResult({
        inputTokens: { total: 7 },
        outputTokens: { total: 2 },
      }),
    continueStream: async () => assert.fail("turn should not continue"),
  }

  const state = await runHarnessTimeSlice({
    agent,
    state: createHarnessWorkflowState({
      prompt: "triage this issue",
      sessionId: "triage-2",
    }),
    destroyOnFinish: true,
    writable: new WritableStream(),
    onNativeUsage: () => nativeUsageReports++,
  })

  assert.deepEqual(state.finalResult?.usage, {
    inputTokens: 7,
    outputTokens: 2,
  })
  assert.equal(nativeUsageReports, 1)
  assert.equal(destroyed, 1)
})

test("normalizes finite flat AI SDK usage only", () => {
  assert.deepEqual(
    toWorkflowUsageSummary({ inputTokens: 12, outputTokens: 3 }),
    { inputTokens: 12, outputTokens: 3 }
  )
  assert.equal(
    toWorkflowUsageSummary({
      inputTokens: { total: 12 },
      outputTokens: { total: 3 },
    }),
    undefined
  )
  assert.equal(
    toWorkflowUsageSummary({ inputTokens: Number.POSITIVE_INFINITY }),
    undefined
  )
})
