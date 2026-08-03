import assert from "node:assert/strict"
import test from "node:test"

import { teardownTriageRun } from "./cancel-run"

test("tears down workflow before sandbox", async () => {
  const calls: string[] = []
  await teardownTriageRun(
    "run-1",
    { workflowRunId: "workflow-1", externalSandboxName: null },
    {
      cancelWorkflow: async () => {
        calls.push("workflow")
      },
      destroySandbox: async (id) => {
        calls.push(`sandbox:${id}`)
      },
      stopExternalSandbox: async () => {
        calls.push("external")
      },
    }
  )
  assert.deepEqual(calls, ["workflow", "sandbox:triage-run-1"])
})

test("tolerates already-gone resources", async () => {
  await teardownTriageRun(
    "run-1",
    { workflowRunId: "workflow-1", externalSandboxName: "sandbox-1" },
    {
      cancelWorkflow: async () => {
        throw new Error("404 not found")
      },
      destroySandbox: async () => {
        throw new Error("not found")
      },
      stopExternalSandbox: async () => {
        throw new Error("already stopped")
      },
    }
  )
})

test("stops externally owned sandboxes without destroying them", async () => {
  const calls: string[] = []
  await teardownTriageRun(
    "run-1",
    { workflowRunId: null, externalSandboxName: "sandbox-1" },
    {
      cancelWorkflow: async () => {
        calls.push("workflow")
      },
      destroySandbox: async () => {
        calls.push("destroy")
      },
      stopExternalSandbox: async (name) => {
        calls.push(`stop:${name}`)
      },
    }
  )
  assert.deepEqual(calls, ["stop:sandbox-1"])
})

test("propagates real teardown failures", async () => {
  await assert.rejects(
    teardownTriageRun(
      "run-1",
      { workflowRunId: "workflow-1", externalSandboxName: null },
      {
        cancelWorkflow: async () => {
          throw new Error("permission denied")
        },
        destroySandbox: async () => {},
        stopExternalSandbox: async () => {},
      }
    ),
    /permission denied/
  )
})
