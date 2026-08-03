import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { buildGraders } from "../build-graders.ts";
import type { TaskExpectation } from "../graders/types.ts";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "../..");
const triageDir = join(packageDir, "triage");

test("validates every tracked Harbor task", async () => {
  const tasks = (await readdir(triageDir, { withFileTypes: true })).filter(
    (entry) => entry.isDirectory()
  );
  assert.ok(tasks.length > 0);

  for (const task of tasks) {
    const taskDir = join(triageDir, task.name);
    const [instruction, config, expectedSource, graderSource, testScript] =
      await Promise.all([
        readFile(join(taskDir, "instruction.md"), "utf8"),
        readFile(join(taskDir, "task.toml"), "utf8"),
        readFile(join(taskDir, "tests", "expected.json"), "utf8"),
        readFile(join(taskDir, "tests", "grader.ts"), "utf8"),
        readFile(join(taskDir, "tests", "test.sh"), "utf8"),
      ]);
    const expected = JSON.parse(expectedSource) as TaskExpectation;
    assert.equal(task.name, expected.jiraKey.toLowerCase());
    assert.match(instruction, new RegExp(expected.jiraKey));
    assert.match(config, new RegExp(`jira_key = "${expected.jiraKey}"`));
    assert.match(config, /^components = /m);
    assert.match(config, /^why_selected = /m);
    assert.match(config, /^ground_truth_quote = /m);
    assert.match(graderSource, /workflowCompleted\(\)/);
    assert.match(graderSource, /overallVerdict\(\)/);
    assert.match(graderSource, /versionMatrix\(\)/);
    if (expected.expectedArtifacts.some((artifact) => artifact.required)) {
      assert.match(graderSource, /requiredArtifacts\(\)/);
    } else {
      assert.doesNotMatch(graderSource, /requiredArtifacts\(\)/);
    }
    if (expected.expectedProcess?.globalShell) {
      assert.match(graderSource, /globalShell\(\)/);
    } else {
      assert.doesNotMatch(graderSource, /globalShell\(\)/);
    }
    if (expected.expectedProcess?.serviceWorker) {
      assert.match(graderSource, /serviceWorkerReset\(\)/);
    } else {
      assert.doesNotMatch(graderSource, /serviceWorkerReset\(\)/);
    }
    if (expected.expectedProcess?.skills) {
      assert.match(graderSource, /requiredSkills\(\)/);
    } else {
      assert.doesNotMatch(graderSource, /requiredSkills\(\)/);
    }
    assert.match(testScript, /\/tests\/grader\.mjs/);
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
