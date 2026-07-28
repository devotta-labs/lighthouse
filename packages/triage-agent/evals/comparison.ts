import {
  evaluateGlobalShellProcess,
  type GlobalShellExpectation,
} from "./global-shell.ts"
import {
  evaluateServiceWorkerReset,
  type ServiceWorkerExpectation,
} from "./service-worker.ts"
import { evaluateSkillInvocations, type SkillExpectation } from "./skills.ts"

const VERSION_LINES = ["2.44", "2.43", "2.42", "2.41"] as const

export type DatasetCheck = {
  dhis2Version: string
  verdict: string
  verdictSource: string
}

export type DatasetCase = {
  jiraKey: string
  summary: string
  expectedProcess?: {
    globalShell?: GlobalShellExpectation
    serviceWorker?: ServiceWorkerExpectation
    skills?: SkillExpectation
  }
  expectedResult: {
    overallVerdict: string
    checks: DatasetCheck[]
  }
  expectedArtifacts: Array<{
    displayName: string
    fileType: string
    required?: boolean
  }>
}

export type EvaluationResult = {
  overallVerdict: string
  checks: Array<{ dhis2Version: string; verdict: string }>
}

export type EvaluationComparison = {
  rows: string[]
  hardMismatches: number
}

function versionLine(version: string): string | undefined {
  return VERSION_LINES.find((line) => version.startsWith(line))
}

export function compareEvaluation(
  expected: DatasetCase,
  result: EvaluationResult,
  artifacts: Array<{ fileType: string }>,
  transcript: unknown[]
): EvaluationComparison {
  const rows: string[] = []
  let hardMismatches = 0

  const overallMatch =
    result.overallVerdict === expected.expectedResult.overallVerdict
  if (!overallMatch) hardMismatches += 1
  rows.push(
    `overall: expected ${expected.expectedResult.overallVerdict}, got ${result.overallVerdict} ${overallMatch ? "✓" : "✗"}`
  )

  for (const expectedCheck of expected.expectedResult.checks) {
    const line = versionLine(expectedCheck.dhis2Version)
    const actual = result.checks.find(
      (check) => versionLine(check.dhis2Version) === line
    )
    const strict =
      expectedCheck.verdictSource === "jiraComment" ||
      expectedCheck.verdictSource === "verifiedRun"
    if (!actual) {
      if (strict) hardMismatches += 1
      rows.push(
        `${line}: expected ${expectedCheck.verdict} (${expectedCheck.verdictSource}), no check reported ${strict ? "✗" : "–"}`
      )
      continue
    }
    const match = actual.verdict === expectedCheck.verdict
    if (!match && strict) hardMismatches += 1
    rows.push(
      `${line}: expected ${expectedCheck.verdict} (${expectedCheck.verdictSource}), got ${actual.verdict} ${match ? "✓" : strict ? "✗" : "– (informational)"}`
    )
  }

  const requiresVideo = expected.expectedArtifacts.some(
    (artifact) => artifact.required && artifact.fileType.startsWith("video/")
  )
  if (requiresVideo && result.overallVerdict === "reproduced") {
    const hasVideo = artifacts.some((artifact) =>
      artifact.fileType.startsWith("video/")
    )
    if (!hasVideo) hardMismatches += 1
    rows.push(`recording artifact: ${hasVideo ? "present ✓" : "missing ✗"}`)
  }

  if (expected.expectedProcess?.globalShell) {
    const processComparison = evaluateGlobalShellProcess(
      expected.expectedProcess.globalShell,
      transcript
    )
    rows.push(...processComparison.rows)
    hardMismatches += processComparison.hardMismatches
  }

  if (expected.expectedProcess?.serviceWorker) {
    const serviceWorkerComparison = evaluateServiceWorkerReset(
      expected.expectedProcess.serviceWorker,
      transcript
    )
    rows.push(...serviceWorkerComparison.rows)
    hardMismatches += serviceWorkerComparison.hardMismatches
  }

  if (expected.expectedProcess?.skills) {
    const skillComparison = evaluateSkillInvocations(
      expected.expectedProcess.skills,
      transcript
    )
    rows.push(...skillComparison.rows)
    hardMismatches += skillComparison.hardMismatches
  }

  return { rows, hardMismatches }
}
