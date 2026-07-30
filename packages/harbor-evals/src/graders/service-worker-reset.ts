import { evaluateServiceWorkerReset } from "../service-worker.ts"
import { comparisonResult } from "./result.ts"
import type { Grader } from "./types.ts"

export function serviceWorkerReset(): Grader {
  return ({ record, expected }) => {
    const expectation = expected.expectedProcess?.serviceWorker
    if (!expectation) {
      return comparisonResult({
        id: "service_worker_reset",
        total: 0,
        failed: 0,
        rows: [],
        requiredForPass: false,
      })
    }
    const comparison = evaluateServiceWorkerReset(
      expectation,
      record.transcript ?? []
    )
    return comparisonResult({
      id: "service_worker_reset",
      total: comparison.hardChecks,
      failed: comparison.hardMismatches,
      rows: comparison.rows,
    })
  }
}
