import { readFile } from "node:fs/promises";
import nodePath from "node:path";

import { taskExpectationSchema } from "../expectation.ts";
import type { TaskExpectation } from "../graders/types.ts";

const { join } = nodePath;

const packageDir = join(import.meta.dirname, "../..");

export const readExpectation = async (
  jiraKey: string
): Promise<TaskExpectation> => {
  const path = join(
    packageDir,
    "triage",
    jiraKey.toLowerCase(),
    "tests",
    "expected.json"
  );

  return taskExpectationSchema.parse(JSON.parse(await readFile(path, "utf-8")));
};
