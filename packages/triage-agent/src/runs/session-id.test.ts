import assert from "node:assert/strict";
import test from "node:test";

import { triageSessionId } from "./session-id";

test("builds the canonical triage session id", () => {
  assert.equal(triageSessionId("abc"), "triage-abc");
});
