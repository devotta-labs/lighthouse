import {
  defineSuite,
  overallVerdict,
  versionMatrix,
  workflowCompleted,
} from "../../../src/graders/index.ts";
import { runTaskSuiteCli } from "../../../src/task-grader.ts";

await runTaskSuiteCli(
  defineSuite([workflowCompleted(), overallVerdict(), versionMatrix()])
);
