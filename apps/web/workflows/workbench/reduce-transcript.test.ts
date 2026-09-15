import assert from "node:assert/strict";
import test from "node:test";

import type { TriageUIMessage } from "@workspace/triage-agent";
import type { InferUIMessageChunk } from "ai";

import { reduceTranscriptChunks } from "./reduce-transcript.ts";

const chunks = (
  values: InferUIMessageChunk<TriageUIMessage>[]
): InferUIMessageChunk<TriageUIMessage>[] => values;

test("reduces text and tool chunks into one message", async () => {
  const messages = await reduceTranscriptChunks(
    chunks([
      { type: "start", messageId: "assistant-1" },
      { id: "text-1", type: "text-start" },
      { delta: "Hello ", id: "text-1", type: "text-delta" },
      { delta: "world", id: "text-1", type: "text-delta" },
      { id: "text-1", type: "text-end" },
      {
        input: { command: "pwd" },
        toolCallId: "tool-1",
        toolName: "bash",
        type: "tool-input-available",
      },
      {
        output: "ok",
        toolCallId: "tool-1",
        type: "tool-output-available",
      },
      { finishReason: "stop", type: "finish" },
    ])
  );

  assert.equal(messages.length, 1);
  assert.equal(messages[0]?.parts[0]?.type, "text");
  assert.equal(messages[0]?.parts[0]?.text, "Hello world");
  assert.equal(messages[0]?.parts[1]?.type, "tool-bash");
  assert.equal(messages[0]?.parts[1]?.state, "output-available");
  assert.equal(messages[0]?.parts[1]?.toolCallId, "tool-1");
  assert.deepEqual(messages[0]?.parts[1]?.input, { command: "pwd" });
  assert.equal(messages[0]?.parts[1]?.output, "ok");
});

test("keeps messages from multiple start chunks in insertion order", async () => {
  const messages = await reduceTranscriptChunks(
    chunks([
      { messageId: "assistant-1", type: "start" },
      { id: "text-1", type: "text-start" },
      { delta: "First", id: "text-1", type: "text-delta" },
      { id: "text-1", type: "text-end" },
      { messageId: "assistant-2", type: "start" },
      { id: "text-2", type: "text-start" },
      { delta: "Second", id: "text-2", type: "text-delta" },
      { id: "text-2", type: "text-end" },
      { finishReason: "stop", type: "finish" },
    ])
  );

  assert.deepEqual(
    messages.map((message) => message.id),
    ["assistant-1", "assistant-2"]
  );
});
