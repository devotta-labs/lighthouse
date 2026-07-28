import { readFile } from "node:fs/promises"
import { basename, resolve } from "node:path"

import { loadDataset, packageDir } from "./dataset.ts"
import { gradeRunRecord, type LegacyRunRecord } from "./grade-run.ts"

async function normalized(run: LegacyRunRecord) {
  const dataset = await loadDataset()
  const expected = dataset.cases.find((entry) => entry.jiraKey === run.jiraKey)
  if (!expected) throw new Error(`No dataset case for ${run.jiraKey}`)
  const grade = await gradeRunRecord(run)
  const strictChecks = expected.expectedResult.checks
    .filter((check) => check.verdictSource !== "inferred")
    .map((check) => {
      const line = check.dhis2Version.slice(0, 4)
      const actual = run.result?.checks.find((candidate) =>
        candidate.dhis2Version.startsWith(line)
      )
      return {
        line,
        expected: check.verdict,
        actual: actual?.verdict ?? null,
      }
    })
  return {
    jiraKey: run.jiraKey,
    passed: grade.passed,
    workflowCompleted: grade.workflowCompleted,
    hardMismatches: grade.hardMismatches,
    overallVerdict: run.result?.overallVerdict ?? null,
    strictChecks,
    processRows: grade.rows.filter(
      (row) => !row.startsWith("overall:") && !/^2\.\d\d:/.test(row)
    ),
  }
}

const [legacyArgument, harborArgument] = process.argv.slice(2)
if (!legacyArgument || !harborArgument) {
  throw new Error(
    "Usage: pnpm parity <legacy-run.json> <harbor-trial/verifier/run.json>"
  )
}

const legacyPath = resolve(packageDir, legacyArgument!)
const harborPath = resolve(packageDir, harborArgument!)
const [legacy, harbor] = await Promise.all(
  [legacyPath, harborPath].map(async (path) => {
    const run = JSON.parse(await readFile(path, "utf8")) as LegacyRunRecord
    return { path, value: await normalized(run) }
  })
)
const legacyRun = legacy!
const harborRun = harbor!
const same =
  legacyRun.value.passed &&
  harborRun.value.passed &&
  legacyRun.value.overallVerdict === harborRun.value.overallVerdict &&
  JSON.stringify(legacyRun.value.strictChecks) ===
    JSON.stringify(harborRun.value.strictChecks)
console.log(
  JSON.stringify(
    {
      same,
      legacy: { file: basename(legacyRun.path), ...legacyRun.value },
      harbor: { file: basename(harborRun.path), ...harborRun.value },
    },
    null,
    2
  )
)
if (!same) process.exitCode = 1
