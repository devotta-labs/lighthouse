import assert from "node:assert/strict";
import test from "node:test";

import { evaluateServiceWorkerReset } from "../service-worker.ts";

const expectation = { required: true };

function uiMessages(...commands: string[]) {
  return commands.map((command, index) => ({
    id: String(index),
    parts: [
      {
        input: { command },
        output: { exitCode: 0, stdout: "" },
        state: "output-available",
        type: "tool-bash",
      },
    ],
    role: "assistant",
  }));
}

test("passes when service workers are unregistered and caches cleared", () => {
  const comparison = evaluateServiceWorkerReset(
    expectation,
    uiMessages(
      'agent-browser eval "for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k)"'
    )
  );

  assert.equal(comparison.hardMismatches, 0);
});

test("fails when the browser cache is never reset", () => {
  const comparison = evaluateServiceWorkerReset(
    expectation,
    uiMessages(
      "curl -fsS -u admin:district http://localhost:8080/api/apps",
      "agent-browser open http://localhost:8080/dhis-web-dashboard/"
    )
  );

  assert.equal(comparison.hardMismatches, 2);
});

test("counts unregistering without cache clearing as one mismatch", () => {
  const comparison = evaluateServiceWorkerReset(
    expectation,
    uiMessages(
      'agent-browser eval "for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister()"'
    )
  );

  assert.equal(comparison.hardMismatches, 1);
});

test("reports rows without mismatches when not required", () => {
  const comparison = evaluateServiceWorkerReset(
    { required: false },
    uiMessages("agent-browser open http://localhost:8080")
  );

  assert.equal(comparison.hardMismatches, 0);
  assert.equal(comparison.rows.length, 2);
});
