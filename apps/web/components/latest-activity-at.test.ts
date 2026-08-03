import assert from "node:assert/strict"
import test from "node:test"

import type { TriageUIMessage } from "@workspace/triage-agent"

import { latestActivityAt } from "./latest-activity-at.ts"

const message = (parts: TriageUIMessage["parts"]): TriageUIMessage => ({
  id: "message",
  role: "assistant",
  parts,
})

test("returns the latest recorded activity timestamp", () => {
  assert.equal(
    latestActivityAt([
      message([
        { type: "data-activity", data: { at: 100 } },
        { type: "data-activity", data: { at: 300 } },
      ]),
      message([{ type: "data-activity", data: { at: 200 } }]),
    ]),
    300
  )
})

test("returns null when messages have no activity parts", () => {
  assert.equal(
    latestActivityAt([message([{ type: "text", text: "hello" }])]),
    null
  )
})
