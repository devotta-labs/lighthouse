import assert from "node:assert/strict";
import test from "node:test";

import { triageSessionId, verifierSessionId } from "./session-id";

test("builds the canonical triage session id", () => {
  assert.equal(triageSessionId("abc"), "triage-abc");
});

test("builds a Vercel-safe verifier session id", () => {
  const sessionId = verifierSessionId("abc");

  assert.equal(sessionId, "verifier-abc");
  assert.match(sessionId, /^[a-zA-Z0-9_-]+$/u);
});
