import type { TaskExpectation } from "../expectation.ts";
import type { WorkflowRunRecord } from "../run-record.ts";

export type { ExpectedCheck, TaskExpectation } from "../expectation.ts";

export interface GraderContext {
  expected: TaskExpectation;
  record: WorkflowRunRecord;
}

export interface GraderResult {
  gate: boolean;
  id: string;
  requiredForPass: boolean;
  rows: string[];
  score: number;
  weight: number;
}

export type Grader = (context: GraderContext) => GraderResult;

export interface GraderSuite {
  graders: Grader[];
}

export interface SuiteGrade {
  graders: GraderResult[];
  hardChecks: number;
  hardMismatches: number;
  hardScore: number;
  jiraKey: string;
  passed: boolean;
  rows: string[];
  workflowCompleted: boolean;
}
