import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isWorkbenchArtifactPath, WORKBENCH_ARTIFACT_DIRECTORY } from "./tools";

describe("Workbench artifact paths", () => {
  it("allows files only below the dedicated output directory", () => {
    assert.equal(
      isWorkbenchArtifactPath(`${WORKBENCH_ARTIFACT_DIRECTORY}/report.md`),
      true
    );
    assert.equal(
      isWorkbenchArtifactPath(
        `${WORKBENCH_ARTIFACT_DIRECTORY}/../.codex/auth.json`
      ),
      false
    );
    assert.equal(
      isWorkbenchArtifactPath(`${WORKBENCH_ARTIFACT_DIRECTORY}-other/file`),
      false
    );
    assert.equal(isWorkbenchArtifactPath("/root/.codex/auth.json"), false);
  });
});
