import assert from "node:assert/strict";
import { test } from "node:test";
import type { TriageUIMessage } from "@workspace/triage-agent";
import type { DynamicToolUIPart } from "ai";

import { findFinalResponse, segmentParts } from "./parts";

const input: DynamicToolUIPart = {
  type: "dynamic-tool",
  toolName: "inspect",
  toolCallId: "call-1",
  state: "input-available",
  input: { path: "report" },
};
const output: DynamicToolUIPart = {
  ...input,
  state: "output-available",
  output: "done",
};

test("groups adjacent activity while retaining completed output on replay", () => {
  assert.deepEqual(
    segmentParts("message", [
      input,
      { type: "reasoning", text: "Checking the report" },
      { type: "text", text: "  " },
      { type: "step-start" },
      output,
      input,
      { type: "text", text: "The report is ready." },
    ]),
    [
      {
        kind: "activity",
        key: "message-0",
        items: [
          { kind: "tool", key: "message-0", part: output },
          { kind: "reasoning", key: "message-1", text: "Checking the report" },
        ],
      },
      { kind: "text", key: "message-6", text: "The report is ready." },
    ]
  );
});

test("preserves tool failures and separates activity around text", () => {
  const failure: DynamicToolUIPart = {
    ...input,
    state: "output-error",
    errorText: "unavailable",
  };
  const segments = segmentParts("message", [
    { type: "text", text: "Starting" },
    input,
    { type: "text", text: "Finished" },
    failure,
    input,
    { type: "reasoning", text: "Next step" },
  ]);
  assert.deepEqual(
    segments.map((segment) => segment.kind),
    ["text", "activity", "text", "activity"]
  );
  assert.deepEqual(segments[1], {
    kind: "activity",
    key: "message-1",
    items: [{ kind: "tool", key: "message-1", part: failure }],
  });
});

test("finds the last nonempty agent response across trailing tools and user messages", () => {
  const messages: TriageUIMessage[] = [
    {
      id: "first",
      role: "assistant",
      parts: [{ type: "text", text: "Earlier" }],
    },
    {
      id: "answer",
      role: "assistant",
      parts: [
        input,
        { type: "text", text: "Final" },
        output,
        { type: "text", text: "\n" },
      ],
    },
    { id: "tool-only", role: "assistant", parts: [output] },
    { id: "user", role: "user", parts: [{ type: "text", text: "Follow-up" }] },
  ];
  assert.deepEqual(findFinalResponse(messages), {
    kind: "text",
    key: "answer-1",
    text: "Final",
  });
  assert.equal(findFinalResponse(messages.slice(2)), null);
  assert.equal(findFinalResponse([]), null);
});
