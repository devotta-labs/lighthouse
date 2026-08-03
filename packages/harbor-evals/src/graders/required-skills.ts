import { evaluateSkillInvocations } from "../skills.ts";
import { comparisonResult } from "./result.ts";
import type { Grader } from "./types.ts";

export function requiredSkills(): Grader {
  return ({ record, expected }) => {
    const expectation = expected.expectedProcess?.skills;
    if (!expectation) {
      return comparisonResult({
        failed: 0,
        id: "required_skills",
        requiredForPass: false,
        rows: [],
        total: 0,
      });
    }
    const comparison = evaluateSkillInvocations(
      expectation,
      record.transcript ?? []
    );
    return comparisonResult({
      failed: comparison.hardMismatches,
      id: "required_skills",
      rows: comparison.rows,
      total: comparison.hardChecks,
    });
  };
}
