import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { taskExpectationSchema } from "../expectation.ts";

import type { TaskExpectation } from "../graders/types.ts";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "../..");

export async function readExpectation(
  jiraKey: string
): Promise<TaskExpectation> {
  const path = join(
    packageDir,
    "triage",
    jiraKey.toLowerCase(),
    "tests",
    "expected.json"
  );
  return taskExpectationSchema.parse(JSON.parse(await readFile(path, "utf8")));
}
