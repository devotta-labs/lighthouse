import { evaluateServiceWorkerReset } from "../service-worker.ts";
import { comparisonResult } from "./result.ts";
import type { Grader } from "./types.ts";

export function serviceWorkerReset(): Grader {
  return ({ record, expected }) => {
    const expectation = expected.expectedProcess?.serviceWorker;
    if (!expectation) {
      return comparisonResult({
        failed: 0,
        id: "service_worker_reset",
        requiredForPass: false,
        rows: [],
        total: 0,
      });
    }
    const comparison = evaluateServiceWorkerReset(
      expectation,
      record.transcript ?? []
    );
    return comparisonResult({
      failed: comparison.hardMismatches,
      id: "service_worker_reset",
      rows: comparison.rows,
      total: comparison.hardChecks,
    });
  };
}
