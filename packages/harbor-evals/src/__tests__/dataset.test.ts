import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import nodePath from "node:path";
import test from "node:test";

import { buildGraders } from "../build-graders.ts";
import type { TaskExpectation } from "../graders/types.ts";

const { join } = nodePath;

const packageDir = join(import.meta.dirname, "../..");

const triageDir = join(packageDir, "triage");

test("validates every tracked Harbor task", async () => {
  const directoryEntries = await readdir(triageDir, { withFileTypes: true });

  const tasks = directoryEntries.filter((entry) => entry.isDirectory());

  assert.ok(tasks.length > 0);

  for (const task of tasks) {
    const taskDir = join(triageDir, task.name);

    const [instruction, config, expectedSource, graderSource, testScript] =
      await Promise.all([
        readFile(join(taskDir, "instruction.md"), "utf-8"),
        readFile(join(taskDir, "task.toml"), "utf-8"),
        readFile(join(taskDir, "tests", "expected.json"), "utf-8"),
        readFile(join(taskDir, "tests", "grader.ts"), "utf-8"),
        readFile(join(taskDir, "tests", "test.sh"), "utf-8"),
      ]);

    // SAFETY: The JSON is the checked-in generated schema; assertions below verify its required fields.
    const expected = JSON.parse(expectedSource) as TaskExpectation;
    assert.equal(task.name, expected.jiraKey.toLowerCase());
    assert.match(instruction, new RegExp(expected.jiraKey, "u"));
    assert.match(config, new RegExp(`jira_key = "${expected.jiraKey}"`, "u"));
    assert.match(config, /^components = /mu);
    assert.match(config, /^why_selected = /mu);
    assert.match(config, /^ground_truth_quote = /mu);
    assert.match(graderSource, /workflowCompleted\(\)/u);
    assert.match(graderSource, /overallVerdict\(\)/u);
    assert.match(graderSource, /versionMatrix\(\)/u);

    if (expected.expectedArtifacts.some((artifact) => artifact.required)) {
      assert.match(graderSource, /requiredArtifacts\(\)/u);
    } else {
      assert.doesNotMatch(graderSource, /requiredArtifacts\(\)/u);
    }

    if (expected.expectedProcess?.globalShell) {
      assert.match(graderSource, /globalShell\(\)/u);
    } else {
      assert.doesNotMatch(graderSource, /globalShell\(\)/u);
    }

    if (expected.expectedProcess?.serviceWorker) {
      assert.match(graderSource, /serviceWorkerReset\(\)/u);
    } else {
      assert.doesNotMatch(graderSource, /serviceWorkerReset\(\)/u);
    }

    if (expected.expectedProcess?.skills) {
      assert.match(graderSource, /requiredSkills\(\)/u);
    } else {
      assert.doesNotMatch(graderSource, /requiredSkills\(\)/u);
    }

    assert.match(testScript, /\/tests\/grader\.mjs/u);

    for (const line of ["2.44", "2.43", "2.42", "2.41"]) {
      assert.equal(
        expected.expectedResult.checks.filter((check) =>
          check.dhis2Version.startsWith(line)
        ).length,
        1,
        `${expected.jiraKey}: expected one ${line} check`
      );
    }
  }
});

test("compiles every task grader", async () => {
  assert.ok((await buildGraders({ write: false })) > 0);
});
