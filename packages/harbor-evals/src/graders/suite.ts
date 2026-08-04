import type { WorkflowRunRecord } from "../run-record.ts";
import type {
  Grader,
  GraderResult,
  GraderSuite,
  SuiteGrade,
  TaskExpectation,
} from "./types.ts";

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function validateResult(result: GraderResult): void {
  if (
    !Number.isFinite(result.score) ||
    result.score < 0 ||
    result.score > 100
  ) {
    throw new Error(`${result.id}: grader score must be between 0 and 100`);
  }
  if (!Number.isFinite(result.weight) || result.weight < 0) {
    throw new Error(`${result.id}: grader weight must be non-negative`);
  }
}

export function defineSuite(graders: Grader[]): GraderSuite {
  return { graders };
}

export function gradeSuite(
  record: WorkflowRunRecord,
  expected: TaskExpectation,
  suite: GraderSuite
): SuiteGrade {
  if (record.jiraKey !== expected.jiraKey) {
    throw new Error(
      `Run record key ${record.jiraKey} does not match ${expected.jiraKey}`
    );
  }

  const graders: GraderResult[] = [];
  for (const grader of suite.graders) {
    const result = grader({ expected, record });
    validateResult(result);
    if (graders.some((existing) => existing.id === result.id)) {
      throw new Error(`Duplicate grader id ${result.id}`);
    }
    graders.push(result);
    if (result.gate && result.score < 100) {
      break;
    }
  }

  const workflow = graders.find((grader) => grader.id === "workflow_completed");
  const workflowCompleted = workflow?.score === 100;
  const scored = graders.filter((grader) => !grader.gate && grader.weight > 0);
  const totalWeight = scored.reduce((sum, grader) => sum + grader.weight, 0);
  const weightedScore =
    totalWeight === 0
      ? 100
      : scored.reduce((sum, grader) => sum + grader.score * grader.weight, 0) /
        totalWeight;
  const hardScore = workflowCompleted ? round(weightedScore) : 0;
  const hardMismatches = workflowCompleted
    ? round(
        scored.reduce(
          (sum, grader) => sum + grader.weight * ((100 - grader.score) / 100),
          0
        )
      )
    : 1;
  const passed =
    workflowCompleted &&
    graders
      .filter((grader) => grader.requiredForPass)
      .every((grader) => grader.score === 100);

  return {
    graders,
    hardChecks: workflowCompleted ? totalWeight : 1,
    hardMismatches,
    hardScore,
    jiraKey: record.jiraKey,
    passed,
    rows: graders.flatMap((grader) => grader.rows),
    workflowCompleted,
  };
}
