import {
  defineSuite,
  globalShell,
  overallVerdict,
  requiredArtifacts,
  requiredSkills,
  versionMatrix,
  workflowCompleted,
} from "../../../src/graders/index.ts";
import { runTaskSuiteCli } from "../../../src/task-grader.ts";

await runTaskSuiteCli(
  defineSuite([
    workflowCompleted(),
    overallVerdict(),
    versionMatrix(),
    requiredArtifacts(),
    globalShell(),
    requiredSkills(),
  ])
);
