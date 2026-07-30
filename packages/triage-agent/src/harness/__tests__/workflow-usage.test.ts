import assert from "node:assert/strict"
import test from "node:test"

import {
  createExecutionHarnessAdapter,
  transformHarnessUsageForWorkflow,
} from "../index.ts"

test("execution harnesses expose provider-owned workflow usage transformers", () => {
  const claude = createExecutionHarnessAdapter({
    provider: "claude-code",
    oauthToken: "claude-test-token",
    reasoningEffort: "medium",
  })
  const codex = createExecutionHarnessAdapter({
    provider: "codex",
    reasoningEffort: "medium",
  })
  const usage = {
    inputTokens: 120,
    outputTokens: 30,
    totalTokens: 150,
  }

  assert.ok(claude.workflowUsageTransformer)
  assert.ok(codex.workflowUsageTransformer)
  assert.deepEqual(claude.workflowUsageTransformer(usage), {
    inputTokens: 120,
    outputTokens: 30,
  })
  assert.deepEqual(codex.workflowUsageTransformer(usage), {
    inputTokens: 120,
    outputTokens: 30,
  })
})

test("reports when the harness usage shape no longer needs transformation", () => {
  const errors: string[] = []

  const transformed = transformHarnessUsageForWorkflow(
    "claude-code",
    {
      inputTokens: { total: 120 },
      outputTokens: { total: 30 },
    },
    (message) => errors.push(message)
  )

  assert.deepEqual(transformed, {
    inputTokens: 120,
    outputTokens: 30,
  })
  assert.deepEqual(errors, [
    "[triage claude-code] harness usage is already nested; remove the Workflow Harness usage compatibility shim.",
  ])
})
