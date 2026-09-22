import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import nodePath from "node:path";
import test from "node:test";

import {
  defineSuite,
  overallVerdict,
  versionMatrix,
  workflowCompleted,
} from "../graders/index.ts";
import { runTaskGrader } from "../task-grader.ts";
import { readExpectation } from "./fixtures.ts";

const { join } = nodePath;

const suite = defineSuite([
  workflowCompleted(),
  overallVerdict(),
  versionMatrix(),
]);

test("writes normalized rewards with partial hard-grader credit", async () => {
  const directory = await mkdtemp(join(tmpdir(), "harbor-task-grader-"));

  const paths = {
    comparison: join(directory, "comparison.json"),
    expected: join(directory, "expected.json"),
    reward: join(directory, "reward.json"),
    run: join(directory, "run.json"),
  };

  try {
    const expected = await readExpectation("DHIS2-21870");
    await Promise.all([
      writeFile(
        paths.run,
        JSON.stringify({
          jiraKey: expected.jiraKey,
          result: {
            checks: [
              {
                apps: [],
                details: "Incorrect result.",
                dhis2Version: "2.44 (dev)",
                verdict: "reproduced",
              },
              {
                apps: [],
                details: "The import succeeded.",
                dhis2Version: "2.43",
                verdict: "notReproduced",
              },
              {
                apps: [],
                details: "The import returned E1007.",
                dhis2Version: "2.42",
                verdict: "reproduced",
              },
              {
                apps: [],
                details: "The import returned E1007.",
                dhis2Version: "2.41",
                verdict: "reproduced",
              },
            ],
            overallVerdict: "reproduced",
            summary: "One version verdict was incorrect.",
          },
          runStatus: "succeeded",
        })
      ),
      writeFile(paths.expected, JSON.stringify(expected)),
    ]);

    await runTaskGrader(paths, suite);

    const rewards = JSON.parse(await readFile(paths.reward, "utf-8"));
    assert.deepEqual(rewards, {
      hard_grader: 0.8,
      reward: 0.8,
      workflow_completed: 1,
    });
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});

test("rejects malformed run records before writing a reward", async () => {
  const directory = await mkdtemp(join(tmpdir(), "harbor-task-grader-"));

  const paths = {
    comparison: join(directory, "comparison.json"),
    expected: join(directory, "expected.json"),
    reward: join(directory, "reward.json"),
    run: join(directory, "run.json"),
  };

  try {
    const expected = await readExpectation("DHIS2-21654");
    await Promise.all([
      writeFile(
        paths.run,
        JSON.stringify({
          jiraKey: expected.jiraKey,
          result: { checks: [], overallVerdict: "maybe" },
          runStatus: "succeeded",
        })
      ),
      writeFile(paths.expected, JSON.stringify(expected)),
    ]);

    await assert.rejects(runTaskGrader(paths, suite), { name: "ZodError" });
    await assert.rejects(readFile(paths.reward), { code: "ENOENT" });
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
});
