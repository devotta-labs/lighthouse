import assert from "node:assert/strict"
import test from "node:test"

import { requestApp } from "./workflow-client.ts"

test("workflow requests preserve Request and init headers", async () => {
  const originalFetch = globalThis.fetch
  const originalSecret = process.env.TRIAGE_WORKFLOW_SECRET
  let receivedHeaders: Headers | undefined

  process.env.TRIAGE_WORKFLOW_SECRET = "workflow-secret"
  globalThis.fetch = async (_input, init) => {
    receivedHeaders = new Headers(init?.headers)
    return new Response(null, { status: 204 })
  }

  try {
    const request = new Request("https://example.test/api/triage/runs", {
      headers: {
        accept: "application/json",
        "content-type": "text/plain",
      },
    })

    await requestApp(request, {
      headers: {
        "content-type": "application/json",
        "x-workflow-client": "test",
      },
    })

    assert.equal(receivedHeaders?.get("accept"), "application/json")
    assert.equal(receivedHeaders?.get("content-type"), "application/json")
    assert.equal(receivedHeaders?.get("x-workflow-client"), "test")
    assert.equal(
      receivedHeaders?.get("authorization"),
      "Bearer workflow-secret"
    )

    await requestApp("https://example.test/api/triage/runs", {
      headers: { authorization: "Bearer harbor-secret" },
    })

    assert.equal(receivedHeaders?.get("authorization"), "Bearer harbor-secret")
  } finally {
    globalThis.fetch = originalFetch
    if (originalSecret === undefined) {
      delete process.env.TRIAGE_WORKFLOW_SECRET
    } else {
      process.env.TRIAGE_WORKFLOW_SECRET = originalSecret
    }
  }
})
