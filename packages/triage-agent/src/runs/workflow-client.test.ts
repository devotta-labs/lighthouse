import assert from "node:assert/strict";
import test from "node:test";

import {
  fetchTriageRunRecord,
  requestApp,
  startWorkflowRun,
  triageRunUrl,
} from "./workflow-client.ts";

test("builds a ticket-scoped triage run URL", () => {
  assert.equal(
    triageRunUrl(
      "https://factory.example",
      "DHIS2-12345",
      "run/with-special-characters"
    ),
    "https://factory.example/triage/DHIS2-12345/runs/run%2Fwith-special-characters"
  );
});

test("workflow requests preserve Request and init headers", async () => {
  const originalFetch = globalThis.fetch;
  let receivedHeaders: Headers | undefined;

  globalThis.fetch = async (_input, init) => {
    receivedHeaders = new Headers(init?.headers);

    return new Response(null, { status: 204 });
  };

  try {
    const request = new Request("https://example.test/api/triage/runs", {
      headers: {
        accept: "application/json",
        "content-type": "text/plain",
      },
    });

    await requestApp(request, {
      headers: {
        "content-type": "application/json",
        "x-workflow-client": "test",
      },
    });

    assert.equal(receivedHeaders?.get("accept"), "application/json");
    assert.equal(receivedHeaders?.get("content-type"), "application/json");
    assert.equal(receivedHeaders?.get("x-workflow-client"), "test");
    assert.equal(receivedHeaders?.get("authorization"), null);

    await requestApp("https://example.test/api/triage/runs", {
      headers: { "x-api-key": "harbor-key" },
    });

    assert.equal(receivedHeaders?.get("x-api-key"), "harbor-key");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Harbor sends its Better Auth key without a bearer fallback", async () => {
  const originalFetch = globalThis.fetch;
  const requests: { url: string; headers: Headers }[] = [];

  globalThis.fetch = async (input, init) => {
    requests.push({
      headers: new Headers(init?.headers),
      url: String(input),
    });

    if (String(input).endsWith("/api/triage/runs")) {
      return Response.json({
        convexRunId: "4b9f2c1e-8a3d-4f6b-9c2e-1d7a5b3c9e0f",
        workflowRunId: "workflow-1",
      });
    }

    return Response.json({
      artifacts: [],
      run: {
        createdAt: 1,
        harness: "claude-code",
        id: "4b9f2c1e-8a3d-4f6b-9c2e-1d7a5b3c9e0f",
        skipVerifier: true,
        stages: {
          triage: { status: "pending" },
          verifier: { status: "skipped" },
        },
        status: "queued",
        ticketId: "7c1e3a5b-2d4f-4e8a-b6c9-0f1a2b3c4d5e",
        ticketSnapshot: {
          affectedVersions: [],
          comments: [],
          description: "",
          summary: "Ticket",
        },
      },
    });
  };

  try {
    await startWorkflowRun({
      apiKey: "sf_harbor_test",
      appUrl: "https://example.test",
      harness: "claude-code",
      jiraKey: "DHIS2-12345",
    });
    await fetchTriageRunRecord({
      apiKey: "sf_harbor_test",
      appUrl: "https://example.test",
      convexRunId: "4b9f2c1e-8a3d-4f6b-9c2e-1d7a5b3c9e0f",
    });

    assert.equal(requests.length, 2);

    for (const request of requests) {
      assert.equal(request.headers.get("x-api-key"), "sf_harbor_test");
      assert.equal(request.headers.get("authorization"), null);
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
