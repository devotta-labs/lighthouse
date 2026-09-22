import assert from "node:assert/strict";
import { test } from "node:test";

import type { TriageUIMessage } from "@workspace/triage-agent";
import type { DynamicToolUIPart } from "ai";

import { findFinalResponse, segmentParts } from "./parts";

const input: DynamicToolUIPart = {
  input: { path: "report" },
  state: "input-available",
  toolCallId: "call-1",
  toolName: "inspect",
  type: "dynamic-tool",
};

const output: DynamicToolUIPart = {
  ...input,
  output: "done",
  state: "output-available",
};

test("groups adjacent activity while retaining completed output on replay", () => {
  assert.deepEqual(
    segmentParts("message", [
      input,
      { text: "Checking the report", type: "reasoning" },
      { text: "  ", type: "text" },
      { type: "step-start" },
      output,
      input,
      { text: "The report is ready.", type: "text" },
    ]),
    [
      {
        items: [
          { kind: "tool", key: "message-0", part: output },
          { kind: "reasoning", key: "message-1", text: "Checking the report" },
        ],
        key: "message-0",
        kind: "activity",
      },
      { key: "message-6", kind: "text", text: "The report is ready." },
    ]
  );
});

test("preserves tool failures and separates activity around text", () => {
  const failure: DynamicToolUIPart = {
    ...input,
    errorText: "unavailable",
    state: "output-error",
  };

  const segments = segmentParts("message", [
    { text: "Starting", type: "text" },
    input,
    { text: "Finished", type: "text" },
    failure,
    input,
    { text: "Next step", type: "reasoning" },
  ]);

  assert.deepEqual(
    segments.map((segment) => segment.kind),
    ["text", "activity", "text", "activity"]
  );
  assert.deepEqual(segments[1], {
    items: [{ kind: "tool", key: "message-1", part: failure }],
    key: "message-1",
    kind: "activity",
  });
});

test("finds the last nonempty agent response across trailing tools and user messages", () => {
  const messages: TriageUIMessage[] = [
    {
      id: "first",
      parts: [{ type: "text", text: "Earlier" }],
      role: "assistant",
    },
    {
      id: "answer",
      parts: [
        input,
        { type: "text", text: "Final" },
        output,
        { type: "text", text: "\n" },
      ],
      role: "assistant",
    },
    { id: "tool-only", parts: [output], role: "assistant" },
    { id: "user", parts: [{ type: "text", text: "Follow-up" }], role: "user" },
  ];

  assert.deepEqual(findFinalResponse(messages), {
    key: "answer-1",
    kind: "text",
    text: "Final",
  });
  assert.equal(findFinalResponse(messages.slice(2)), null);
  assert.equal(findFinalResponse([]), null);
});
