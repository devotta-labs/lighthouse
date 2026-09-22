import assert from "node:assert/strict";
import { it } from "node:test";

import { workbenchRunSink } from "./run-sink";

const TURN_ID = "4f2c1b7e-8a3d-4e6f-9b1a-2c3d4e5f6a70";

const ARTIFACT_ID = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";

it("uploads artifacts through the capability endpoint without accepting a storage id", async () => {
  const artifactId = await workbenchRunSink(
    TURN_ID,
    "workflow-secret",
    async (request) => {
      const url = new URL(request.url);
      assert.equal(request.method, "POST");
      assert.equal(url.pathname, "/workbench/artifacts");
      assert.equal(url.searchParams.get("displayName"), "Audit report");
      assert.equal(url.searchParams.get("fileName"), "audit.json");
      assert.equal(url.searchParams.get("turnId"), TURN_ID);
      assert.equal(url.searchParams.has("storageId"), false);
      assert.equal(
        request.headers.get("authorization"),
        "Bearer workflow-secret"
      );
      assert.equal(request.headers.get("content-type"), "application/json");
      assert.deepEqual(
        new Uint8Array(await request.arrayBuffer()),
        new Uint8Array([1, 2, 3])
      );

      return Response.json({ artifactId: ARTIFACT_ID }, { status: 201 });
    }
  ).uploadArtifact({
    data: new Uint8Array([1, 2, 3]),
    displayName: "Audit report",
    fileName: "audit.json",
    fileType: "application/json",
  });

  assert.equal(artifactId, ARTIFACT_ID);
});

it("rejects failed artifact uploads with the response status", async () => {
  await assert.rejects(
    workbenchRunSink(TURN_ID, "workflow-secret", async () =>
      Response.json({ error: "Not authenticated" }, { status: 401 })
    ).uploadArtifact({
      data: new Uint8Array([1]),
      displayName: "Audit report",
      fileName: "audit.json",
      fileType: "application/json",
    }),
    { message: "Artifact upload failed with status 401" }
  );
});
