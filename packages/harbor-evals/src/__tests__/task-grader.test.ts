import assert from "node:assert/strict"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"

import {
  defineSuite,
  overallVerdict,
  versionMatrix,
  workflowCompleted,
} from "../graders/index.ts"
import { runTaskGrader } from "../task-grader.ts"
import { readExpectation } from "./fixtures.ts"

const suite = defineSuite([
  workflowCompleted(),
  overallVerdict(),
  versionMatrix(),
])

test("writes percentage rewards with partial hard-grader credit", async () => {
  const directory = await mkdtemp(join(tmpdir(), "harbor-task-grader-"))
  const paths = {
    run: join(directory, "run.json"),
    expected: join(directory, "expected.json"),
    reward: join(directory, "reward.json"),
    comparison: join(directory, "comparison.json"),
  }

  try {
    const expected = await readExpectation("DHIS2-21870")
    await Promise.all([
      writeFile(
        paths.run,
        JSON.stringify({
          jiraKey: expected.jiraKey,
          runStatus: "succeeded",
          result: {
            overallVerdict: "reproduced",
            summary: "One version verdict was incorrect.",
            checks: [
              {
                dhis2Version: "2.44 (dev)",
                apps: [],
                verdict: "reproduced",
                details: "Incorrect result.",
              },
              {
                dhis2Version: "2.43",
                apps: [],
                verdict: "notReproduced",
                details: "The import succeeded.",
              },
              {
                dhis2Version: "2.42",
                apps: [],
                verdict: "reproduced",
                details: "The import returned E1007.",
              },
              {
                dhis2Version: "2.41",
                apps: [],
                verdict: "reproduced",
                details: "The import returned E1007.",
              },
            ],
          },
        })
      ),
      writeFile(paths.expected, JSON.stringify(expected)),
    ])

    await runTaskGrader(paths, suite)

    const rewards = JSON.parse(await readFile(paths.reward, "utf8"))
    assert.deepEqual(rewards, {
      reward: 80,
      workflow_completed: 100,
      hard_grader: 80,
    })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test("rejects malformed run records before writing a reward", async () => {
  const directory = await mkdtemp(join(tmpdir(), "harbor-task-grader-"))
  const paths = {
    run: join(directory, "run.json"),
    expected: join(directory, "expected.json"),
    reward: join(directory, "reward.json"),
    comparison: join(directory, "comparison.json"),
  }

  try {
    const expected = await readExpectation("DHIS2-21654")
    await Promise.all([
      writeFile(
        paths.run,
        JSON.stringify({
          jiraKey: expected.jiraKey,
          runStatus: "succeeded",
          result: { overallVerdict: "maybe", checks: [] },
        })
      ),
      writeFile(paths.expected, JSON.stringify(expected)),
    ])

    await assert.rejects(runTaskGrader(paths, suite), { name: "ZodError" })
    await assert.rejects(readFile(paths.reward), { code: "ENOENT" })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
