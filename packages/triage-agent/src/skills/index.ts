import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

import { screenRecordingSkill } from "./screen-recording.ts";
import { usingTheAppManagementAppSkill } from "./using-the-app-management-app.ts";
import { usingTheCaptureAppSkill } from "./using-the-capture-app.ts";
import { usingTheImportExportAppSkill } from "./using-the-import-export-app.ts";
import { usingTheLineListingAppSkill } from "./using-the-line-listing-app.ts";
import { usingTheMetadataManagementAppSkill } from "./using-the-metadata-management-app.ts";

export const SkillCategory = {
  AgentTooling: "Agent tooling",
  AppKnowledge: "App knowledge",
} as const;

export type SkillCategory = (typeof SkillCategory)[keyof typeof SkillCategory];

export interface SkillRegistryEntry {
  category: SkillCategory;
  navigationLabel: string;
  skill: HarnessAgentSkill;
}

export const SKILL_CATEGORIES = [
  SkillCategory.AppKnowledge,
  SkillCategory.AgentTooling,
] as const;

export const SKILL_REGISTRY: readonly SkillRegistryEntry[] = [
  {
    category: SkillCategory.AgentTooling,
    navigationLabel: "Screen recording",
    skill: screenRecordingSkill,
  },
  {
    category: SkillCategory.AppKnowledge,
    navigationLabel: "Capture app",
    skill: usingTheCaptureAppSkill,
  },
  {
    category: SkillCategory.AppKnowledge,
    navigationLabel: "App Management app",
    skill: usingTheAppManagementAppSkill,
  },
  {
    category: SkillCategory.AppKnowledge,
    navigationLabel: "Import/Export app",
    skill: usingTheImportExportAppSkill,
  },
  {
    category: SkillCategory.AppKnowledge,
    navigationLabel: "Line Listing app",
    skill: usingTheLineListingAppSkill,
  },
  {
    category: SkillCategory.AppKnowledge,
    navigationLabel: "Metadata Management app",
    skill: usingTheMetadataManagementAppSkill,
  },
];

export const APP_SKILLS: readonly HarnessAgentSkill[] = SKILL_REGISTRY.filter(
  (entry) => entry.category === SkillCategory.AppKnowledge
).map((entry) => entry.skill);

export const TRIAGE_SKILLS: readonly HarnessAgentSkill[] = SKILL_REGISTRY.map(
  (entry) => entry.skill
);
