import { evaluateGlobalShellProcess } from "../global-shell.ts";
import { comparisonResult } from "./result.ts";
import type { Grader } from "./types.ts";

export function globalShell(): Grader {
  return ({ record, expected }) => {
    const expectation = expected.expectedProcess?.globalShell;
    if (!expectation) {
      return comparisonResult({
        failed: 0,
        id: "global_shell",
        requiredForPass: false,
        rows: [],
        total: 0,
      });
    }
    const comparison = evaluateGlobalShellProcess(
      expectation,
      record.transcript ?? []
    );
    return comparisonResult({
      failed: comparison.hardMismatches,
      id: "global_shell",
      rows: comparison.rows,
      total: comparison.hardChecks,
    });
  };
}
