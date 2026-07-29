import { evaluateGlobalShellProcess } from "../global-shell.ts"
import { comparisonResult } from "./result.ts"
import type { Grader } from "./types.ts"

export function globalShell(): Grader {
  return ({ record, expected }) => {
    const expectation = expected.expectedProcess?.globalShell
    if (!expectation) {
      return comparisonResult({
        id: "global_shell",
        total: 0,
        failed: 0,
        rows: [],
        requiredForPass: false,
      })
    }
    const comparison = evaluateGlobalShellProcess(
      expectation,
      record.transcript ?? []
    )
    return comparisonResult({
      id: "global_shell",
      total: comparison.hardChecks,
      failed: comparison.hardMismatches,
      rows: comparison.rows,
    })
  }
}
