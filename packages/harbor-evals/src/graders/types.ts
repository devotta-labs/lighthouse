import type { TriageResult } from "@workspace/triage-agent"

import type { GlobalShellExpectation } from "../global-shell.ts"
import type { WorkflowRunRecord } from "../run-record.ts"
import type { ServiceWorkerExpectation } from "../service-worker.ts"
import type { SkillExpectation } from "../skills.ts"

export type ExpectedCheck = {
  dhis2Version: string
  verdict: string
  verdictSource: string
}

export type TaskExpectation = {
  jiraKey: string
  summary: string
  expectedProcess?: {
    globalShell?: GlobalShellExpectation
    serviceWorker?: ServiceWorkerExpectation
    skills?: SkillExpectation
  }
  expectedResult: {
    overallVerdict: string
    checks: ExpectedCheck[]
  }
  expectedArtifacts: Array<{
    displayName: string
    fileType: string
    required?: boolean
  }>
}

export type GraderContext = {
  record: WorkflowRunRecord
  expected: TaskExpectation
}

export type GraderResult = {
  id: string
  score: number
  weight: number
  requiredForPass: boolean
  gate: boolean
  rows: string[]
}

export type Grader = (context: GraderContext) => GraderResult

export type GraderSuite = {
  graders: Grader[]
}

export type SuiteGrade = {
  jiraKey: string
  passed: boolean
  workflowCompleted: boolean
  hardScore: number
  hardChecks: number
  hardMismatches: number
  graders: GraderResult[]
  rows: string[]
}

export type EvaluationResult = TriageResult
