import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

import { screenRecordingSkill } from "./screen-recording.ts";
import { searchingTheDhis2DocsSkill } from "./searching-the-dhis2-docs.ts";
import { usingTheAppManagementAppSkill } from "./using-the-app-management-app.ts";
import { usingTheCaptureAppSkill } from "./using-the-capture-app.ts";
import { usingTheCommunityOfPracticeApiSkill } from "./using-the-community-of-practice-api.ts";
import { usingTheDhis2PlatformSkill } from "./using-the-dhis2-platform.ts";
import { usingTheImportExportAppSkill } from "./using-the-import-export-app.ts";
import { usingTheJiraApiSkill } from "./using-the-jira-api.ts";
import { usingTheLineListingAppSkill } from "./using-the-line-listing-app.ts";
import { usingTheMetadataManagementAppSkill } from "./using-the-metadata-management-app.ts";

export { agentBrowserSkill } from "./agent-browser.ts";

export const SkillCategory = {
  AgentTooling: "Agent",
  PlatformKnowledge: "Platform",
} as const;

export type SkillCategoryName =
  (typeof SkillCategory)[keyof typeof SkillCategory];

export interface SkillRegistryEntry {
  category: SkillCategoryName;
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
    category: SkillCategory.AgentTooling,
    navigationLabel: "Jira API",
    skill: usingTheJiraApiSkill,
  },
  {
    category: SkillCategory.AgentTooling,
    navigationLabel: "Community of Practice API",
    skill: usingTheCommunityOfPracticeApiSkill,
  },
  {
    category: SkillCategory.AgentTooling,
    navigationLabel: "DHIS2 docs search",
    skill: searchingTheDhis2DocsSkill,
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
  SKILL_REGISTRY.flatMap((entry) =>
    entry.category === SkillCategory.PlatformKnowledge ? [entry.skill] : []
  );

export const TRIAGE_SKILLS: readonly HarnessAgentSkill[] = [
  screenRecordingSkill,
  ...PLATFORM_SKILLS,
];

export const VERIFIER_SKILLS: readonly HarnessAgentSkill[] = [
  usingTheJiraApiSkill,
  usingTheCommunityOfPracticeApiSkill,
  searchingTheDhis2DocsSkill,
];
