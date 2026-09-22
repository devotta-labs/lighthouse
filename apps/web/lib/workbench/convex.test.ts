import assert from "node:assert/strict";
import { it } from "node:test";

import type { Id } from "@workspace/backend/convex/_generated/dataModel";

import { workbenchRunSink } from "./convex";

it("uploads artifacts through the capability endpoint without accepting a storage id", async () => {
  const originalSiteUrl = process.env.NEXT_PUBLIC_CONVEX_SITE_URL;
  process.env.NEXT_PUBLIC_CONVEX_SITE_URL = "https://test.convex.site";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    assert.equal(url.pathname, "/workbench/artifacts");
    assert.equal(url.searchParams.get("displayName"), "Audit report");
    assert.equal(url.searchParams.get("fileName"), "audit.json");
    assert.equal(url.searchParams.get("turnId"), "turn-1");
    assert.equal(url.searchParams.has("storageId"), false);
    assert.equal(
      new Headers(init?.headers).get("authorization"),
      "Bearer workflow-secret"
    );
    assert.deepEqual(
      // SAFETY: This synthetic ID stays inside the test double and is never sent to Convex.
      init?.body,
      new Uint8Array([1, 2, 3])
    );

    return Response.json({ artifactId: "artifact-1" }, { status: 201 });
  };

  try {
    const artifactId = await workbenchRunSink(
      // SAFETY: This synthetic ID stays inside the test double and is never sent to Convex.
      "turn-1" as Id<"workbenchTurns">,
      "workflow-secret"
    ).uploadArtifact({
      data: new Uint8Array([1, 2, 3]),
      displayName: "Audit report",
      fileName: "audit.json",
      fileType: "application/json",
    });

    assert.equal(artifactId, "artifact-1");
  } finally {
    globalThis.fetch = originalFetch;

    if (originalSiteUrl === undefined) {
      delete process.env.NEXT_PUBLIC_CONVEX_SITE_URL;
    } else {
      process.env.NEXT_PUBLIC_CONVEX_SITE_URL = originalSiteUrl;
    }
  }
});
