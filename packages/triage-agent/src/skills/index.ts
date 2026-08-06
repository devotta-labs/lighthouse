import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

import { screenRecordingSkill } from "./screen-recording.ts";
import { usingTheCaptureAppSkill } from "./using-the-capture-app.ts";

export const SkillCategory = {
  AgentTooling: "Agent tooling",
  AppKnowledge: "App knowledge",
} as const;

export type SkillCategory = (typeof SkillCategory)[keyof typeof SkillCategory];

export interface SkillRegistryEntry {
  category: SkillCategory;
  skill: HarnessAgentSkill;
}

export const SKILL_CATEGORIES = [
  SkillCategory.AppKnowledge,
  SkillCategory.AgentTooling,
] as const;

export const SKILL_REGISTRY: readonly SkillRegistryEntry[] = [
  {
    category: SkillCategory.AgentTooling,
    skill: screenRecordingSkill,
  },
  {
    category: SkillCategory.AppKnowledge,
    skill: usingTheCaptureAppSkill,
  },
];

export const APP_SKILLS: readonly HarnessAgentSkill[] = SKILL_REGISTRY.filter(
  (entry) => entry.category === SkillCategory.AppKnowledge
).map((entry) => entry.skill);

export const TRIAGE_SKILLS: readonly HarnessAgentSkill[] = SKILL_REGISTRY.map(
  (entry) => entry.skill
);
