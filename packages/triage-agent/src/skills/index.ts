import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

import { screenRecordingSkill } from "./screen-recording.ts";
import { usingTheCaptureAppSkill } from "./using-the-capture-app.ts";

export const APP_SKILLS: readonly HarnessAgentSkill[] = [
  usingTheCaptureAppSkill,
];

export const TRIAGE_SKILLS: readonly HarnessAgentSkill[] = [
  screenRecordingSkill,
  ...APP_SKILLS,
];
