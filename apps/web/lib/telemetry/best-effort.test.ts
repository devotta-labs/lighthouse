import assert from "node:assert/strict";
import { test } from "node:test";
import { bestEffort } from "./best-effort.ts";

test("telemetry failures and stalled delivery cannot block the application", async () => {
  assert.equal(
    await bestEffort(() => Promise.reject(new Error("Sentry is down"))),
    undefined
  );
  assert.equal(
    await bestEffort(() => new Promise<never>(() => {}), 5),
    undefined
  );
  assert.equal(
    await bestEffort(() => Promise.resolve("delivered")),
    "delivered"
  );
});
