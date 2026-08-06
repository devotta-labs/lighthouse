import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

import { screenRecordingSkill } from "./screen-recording.ts";
import { usingTheAppManagementAppSkill } from "./using-the-app-management-app.ts";
import { usingTheCaptureAppSkill } from "./using-the-capture-app.ts";
import { usingTheDhis2PlatformSkill } from "./using-the-dhis2-platform.ts";
import { usingTheImportExportAppSkill } from "./using-the-import-export-app.ts";
import { usingTheLineListingAppSkill } from "./using-the-line-listing-app.ts";
import { usingTheMetadataManagementAppSkill } from "./using-the-metadata-management-app.ts";

export const SkillCategory = {
  AgentTooling: "Agent",
  PlatformKnowledge: "Platform",
} as const;

export type SkillCategory = (typeof SkillCategory)[keyof typeof SkillCategory];

export interface SkillRegistryEntry {
  category: SkillCategory;
  navigationLabel: string;
  skill: HarnessAgentSkill;
}

export const SKILL_CATEGORIES = [
  SkillCategory.PlatformKnowledge,
  SkillCategory.AgentTooling,
] as const;

export const SKILL_REGISTRY: readonly SkillRegistryEntry[] = [
  {
    category: SkillCategory.AgentTooling,
    navigationLabel: "Screen recording",
    skill: screenRecordingSkill,
  },
  {
    category: SkillCategory.PlatformKnowledge,
    navigationLabel: "DHIS2 platform",
    skill: usingTheDhis2PlatformSkill,
  },
  {
    category: SkillCategory.PlatformKnowledge,
    navigationLabel: "Capture app",
    skill: usingTheCaptureAppSkill,
  },
  {
    category: SkillCategory.PlatformKnowledge,
    navigationLabel: "App Management app",
    skill: usingTheAppManagementAppSkill,
  },
  {
    category: SkillCategory.PlatformKnowledge,
    navigationLabel: "Import/Export app",
    skill: usingTheImportExportAppSkill,
  },
  {
    category: SkillCategory.PlatformKnowledge,
    navigationLabel: "Line Listing app",
    skill: usingTheLineListingAppSkill,
  },
  {
    category: SkillCategory.PlatformKnowledge,
    navigationLabel: "Metadata Management app",
    skill: usingTheMetadataManagementAppSkill,
  },
];

export const PLATFORM_SKILLS: readonly HarnessAgentSkill[] =
  SKILL_REGISTRY.filter(
    (entry) => entry.category === SkillCategory.PlatformKnowledge
  ).map((entry) => entry.skill);

export const TRIAGE_SKILLS: readonly HarnessAgentSkill[] = SKILL_REGISTRY.map(
  (entry) => entry.skill
);
