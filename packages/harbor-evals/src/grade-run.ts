import { readFile, writeFile } from "node:fs/promises"

import {
  compareEvaluation,
  type EvaluationComparison,
  type EvaluationResult,
} from "@workspace/triage-agent/evals/comparison"

import { loadDataset } from "./dataset.ts"

export type LegacyRunRecord = {
  jiraKey: string
  runStatus?: string | null
  result?: EvaluationResult | null
  artifacts?: Array<{ fileType: string }>
  comparison?: EvaluationComparison | null
  transcript?: unknown[]
}

export type HarborGrade = {
  jiraKey: string
  passed: boolean
  workflowCompleted: boolean
  hardMismatches: number
  legacyComparisonParity: boolean
  rows: string[]
}

export async function gradeRunRecord(
  record: LegacyRunRecord
): Promise<HarborGrade> {
  const dataset = await loadDataset()
  const expected = dataset.cases.find(
    (entry) => entry.jiraKey === record.jiraKey
  )
  if (!expected) {
    throw new Error(`No Harbor dataset case found for ${record.jiraKey}`)
  }

  const workflowCompleted =
    record.runStatus === "succeeded" && record.result != null
  const comparison = record.result
    ? compareEvaluation(
        expected,
        record.result,
        record.artifacts ?? [],
        record.transcript ?? []
      )
    : {
        rows: [
          `workflow: expected succeeded with a result, got ${String(record.runStatus)} ✗`,
        ],
        hardMismatches: 1,
      }
  const legacyComparisonParity =
    record.comparison == null ||
    (record.comparison.hardMismatches === comparison.hardMismatches &&
      JSON.stringify(record.comparison.rows) ===
        JSON.stringify(comparison.rows))

  return {
    jiraKey: record.jiraKey,
    passed:
      workflowCompleted &&
      comparison.hardMismatches === 0 &&
      legacyComparisonParity,
    workflowCompleted,
    hardMismatches: comparison.hardMismatches,
    legacyComparisonParity,
    rows: comparison.rows,
  }
}

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name)
  return index < 0 ? undefined : process.argv[index + 1]
}

if (process.argv[1]?.endsWith("grade-run.ts")) {
  const runPath = argument("--run")
  const outputPath = argument("--output")
  if (!runPath || !outputPath) {
    throw new Error(
      "Usage: grade-run.ts --run <run.json> --output <grade.json>"
    )
  }
  const record = JSON.parse(await readFile(runPath, "utf8")) as LegacyRunRecord
  const grade = await gradeRunRecord(record)
  await writeFile(outputPath, `${JSON.stringify(grade, null, 2)}\n`)
  console.log(
    `${grade.jiraKey}: ${grade.passed ? "PASS" : "FAIL"} ` +
      `(${grade.hardMismatches} hard mismatches)`
  )
}
