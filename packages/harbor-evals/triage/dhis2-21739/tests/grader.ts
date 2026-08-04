import {
  defineSuite,
  globalShell,
  overallVerdict,
  serviceWorkerReset,
  versionMatrix,
  workflowCompleted,
} from "../../../src/graders/index.ts";
import { runTaskSuiteCli } from "../../../src/task-grader.ts";

await runTaskSuiteCli(
  defineSuite([
    workflowCompleted(),
    overallVerdict(),
    versionMatrix(),
    globalShell(),
    serviceWorkerReset(),
  ])
);
