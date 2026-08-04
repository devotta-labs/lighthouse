import { comparisonResult } from "./result.ts";
import type { Grader } from "./types.ts";

function artifactMatches(expected: string, actual: string): boolean {
  if (expected === actual) {
    return true;
  }
  return expected.startsWith("video/") && actual.startsWith("video/");
}

export function requiredArtifacts(): Grader {
  return ({ record, expected }) => {
    const required = expected.expectedArtifacts.filter(
      (artifact) => artifact.required
    );
    if (
      record.result?.overallVerdict !== "reproduced" ||
      required.length === 0
    ) {
      return comparisonResult({
        failed: 0,
        id: "required_artifacts",
        requiredForPass: false,
        rows: [],
        total: 0,
      });
    }

    const rows: string[] = [];
    let failed = 0;
    for (const wanted of required) {
      const present = (record.artifacts ?? []).some((actual) =>
        artifactMatches(wanted.fileType, actual.fileType)
      );
      if (!present) {
        failed += 1;
      }
      rows.push(
        `${wanted.displayName}: ${present ? "present ✓" : `missing ${wanted.fileType} ✗`}`
      );
    }
    return comparisonResult({
      failed,
      id: "required_artifacts",
      rows,
      total: required.length,
    });
  };
}
