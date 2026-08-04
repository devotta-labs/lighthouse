import { binaryResult } from "./result.ts";
import type { Grader } from "./types.ts";

export function workflowCompleted(): Grader {
  return ({ record }) => {
    const completed =
      record.runStatus === "succeeded" &&
      record.result !== null &&
      record.result !== undefined;
    return binaryResult({
      gate: true,
      id: "workflow_completed",
      passed: completed,
      row: `workflow: expected succeeded with a result, got ${String(record.runStatus)} ${completed ? "✓" : "✗"}`,
      weight: 0,
    });
  };
}
