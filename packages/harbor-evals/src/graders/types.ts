import type { TriageResult } from "@workspace/triage-agent";

import type { GlobalShellExpectation } from "../global-shell.ts";
import type { WorkflowRunRecord } from "../run-record.ts";
import type { ServiceWorkerExpectation } from "../service-worker.ts";
import type { SkillExpectation } from "../skills.ts";

export interface ExpectedCheck {
  dhis2Version: string;
  verdict: string;
  verdictSource: string;
}

export interface TaskExpectation {
  expectedArtifacts: Array<{
    displayName: string;
    fileType: string;
    required?: boolean;
  }>;
  expectedProcess?: {
    globalShell?: GlobalShellExpectation;
    serviceWorker?: ServiceWorkerExpectation;
    skills?: SkillExpectation;
  };
  expectedResult: {
    overallVerdict: string;
    checks: ExpectedCheck[];
  };
  jiraKey: string;
  summary: string;
}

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

export type EvaluationResult = TriageResult;
