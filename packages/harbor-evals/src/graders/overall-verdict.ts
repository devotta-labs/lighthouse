import { binaryResult } from "./result.ts";
import type { Grader } from "./types.ts";

export function overallVerdict(): Grader {
  return ({ record, expected }) => {
    const actual = record.result?.overallVerdict;
    const wanted = expected.expectedResult.overallVerdict;
    const passed = actual === wanted;
    return binaryResult({
      id: "overall_verdict",
      passed,
      row: `overall: expected ${wanted}, got ${String(actual)} ${passed ? "✓" : "✗"}`,
    });
  };
}
