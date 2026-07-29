import { binaryResult } from "./result.ts"
import type { Grader } from "./types.ts"

export function workflowCompleted(): Grader {
  return ({ record }) => {
    const completed = record.runStatus === "succeeded" && record.result != null
    return binaryResult({
      id: "workflow_completed",
      passed: completed,
      weight: 0,
      gate: true,
      row: `workflow: expected succeeded with a result, got ${String(record.runStatus)} ${completed ? "✓" : "✗"}`,
    })
  }
}
