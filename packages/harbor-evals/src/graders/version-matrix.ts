import { comparisonResult } from "./result.ts";
import type { Grader } from "./types.ts";

const VERSION_LINES = ["2.44", "2.43", "2.42", "2.41"] as const;

const versionLine = (version: string): string | undefined =>
  VERSION_LINES.find((line) => version.startsWith(line));

export const versionMatrix =
  (): Grader =>
  ({ record, expected }) => {
    const rows: string[] = [];
    let total = 0;
    let failed = 0;

    for (const expectedCheck of expected.expectedResult.checks) {
      const line = versionLine(expectedCheck.dhis2Version);

      const actual = record.result?.checks.find(
        (check) => versionLine(check.dhis2Version) === line
      );

      const strict =
        expectedCheck.verdictSource === "jiraComment" ||
        expectedCheck.verdictSource === "verifiedRun";

      if (strict) {
        total += 1;
      }

      if (!actual) {
        if (strict) {
          failed += 1;
        }

        rows.push(
          `${line}: expected ${expectedCheck.verdict} (${expectedCheck.verdictSource}), no check reported ${strict ? "✗" : "–"}`
        );
        continue;
      }

      const passed = actual.verdict === expectedCheck.verdict;

      if (!passed && strict) {
        failed += 1;
      }

      rows.push(
        `${line}: expected ${expectedCheck.verdict} (${expectedCheck.verdictSource}), got ${actual.verdict} ${(() => {
          if (passed) {
            return "✓";
          }

          if (strict) {
            return "✗";
          }

          return "– (informational)";
        })()}`
      );
    }

    return comparisonResult({
      failed,
      id: "version_matrix",
      rows,
      total,
    });
  };
