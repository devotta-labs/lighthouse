import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { taskExpectationSchema } from "./expectation.ts";

import { gradeSuite } from "./graders/suite.ts";
import type { GraderSuite } from "./graders/types.ts";
import { workflowRunRecordSchema } from "./run-record.ts";

export interface TaskGraderPaths {
  comparison: string;
  expected: string;
  reward: string;
  run: string;
}

export async function runTaskGrader(
  paths: TaskGraderPaths,
  suite: GraderSuite
): Promise<void> {
  const [record, expected] = await Promise.all([
    readFile(paths.run, "utf8").then((source) =>
      workflowRunRecordSchema.parse(JSON.parse(source))
    ),
    readFile(paths.expected, "utf8").then((source) =>
      taskExpectationSchema.parse(JSON.parse(source))
    ),
  ]);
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
}

export async function runTaskSuiteCli(suite: GraderSuite): Promise<void> {
  const [run, expected, reward, comparison] = process.argv.slice(2);
  if (!(run && expected && reward && comparison)) {
    throw new Error(
      "Usage: grader.mjs <run.json> <expected.json> " +
        "<reward.json> <comparison.json>"
    );
  }
  await runTaskGrader({ comparison, expected, reward, run }, suite);
}
