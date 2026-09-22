import { mkdir, readFile, writeFile } from "node:fs/promises";
import nodePath from "node:path";

import { taskExpectationSchema } from "./expectation.ts";
import { gradeSuite } from "./graders/suite.ts";
import type { GraderSuite } from "./graders/types.ts";
import { workflowRunRecordSchema } from "./run-record.ts";

const { dirname } = nodePath;

export interface TaskGraderPaths {
  comparison: string;
  expected: string;
  reward: string;
  run: string;
}

export const runTaskGrader = async (
  paths: TaskGraderPaths,
  suite: GraderSuite
): Promise<void> => {
  const [runSource, expectedSource] = await Promise.all([
    readFile(paths.run, "utf-8"),
    readFile(paths.expected, "utf-8"),
  ]);

  const record = workflowRunRecordSchema.parse(JSON.parse(runSource));
  const expected = taskExpectationSchema.parse(JSON.parse(expectedSource));

  const grade = gradeSuite(record, expected, suite);
  const hardReward = grade.hardScore / 100;

  const rewards = {
    hard_grader: hardReward,
    reward: grade.workflowCompleted ? hardReward : 0,
    workflow_completed: grade.workflowCompleted ? 1 : 0,
  };

  await mkdir(dirname(paths.reward), { recursive: true });
  await Promise.all([
    writeFile(paths.reward, `${JSON.stringify(rewards, null, 2)}\n`),
    writeFile(paths.comparison, `${JSON.stringify(grade, null, 2)}\n`),
  ]);

  for (const row of grade.rows) {
    console.log(row);
  }

  console.log(
    `${grade.jiraKey}: ${grade.passed ? "PASS" : "FAIL"} ` +
      `(${grade.hardScore}% hard score; ` +
      `${grade.hardMismatches}/${grade.hardChecks} hard mismatches)`
  );
};

export const runTaskSuiteCli = async (suite: GraderSuite): Promise<void> => {
  const [run, expected, reward, comparison] = process.argv.slice(2);

  if (!(run && expected && reward && comparison)) {
    throw new Error(
      "Usage: grader.mjs <run.json> <expected.json> " +
        "<reward.json> <comparison.json>"
    );
  }

  await runTaskGrader({ comparison, expected, reward, run }, suite);
};
