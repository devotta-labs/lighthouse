import { evaluateSkillInvocations } from "../skills.ts"
import { comparisonResult } from "./result.ts"
import type { Grader } from "./types.ts"

export function requiredSkills(): Grader {
  return ({ record, expected }) => {
    const expectation = expected.expectedProcess?.skills
    if (!expectation) {
      return comparisonResult({
        id: "required_skills",
        total: 0,
        failed: 0,
        rows: [],
        requiredForPass: false,
      })
    }
    const comparison = evaluateSkillInvocations(
      expectation,
      record.transcript ?? []
    )
    return comparisonResult({
      id: "required_skills",
      total: comparison.hardChecks,
      failed: comparison.hardMismatches,
      rows: comparison.rows,
    })
  }
}
