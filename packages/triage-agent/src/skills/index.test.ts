import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { TRIAGE_INSTRUCTIONS } from "../agent/prompt.ts";
import {
  PLATFORM_SKILLS,
  SKILL_CATEGORIES,
  SKILL_REGISTRY,
  SkillCategory,
  TRIAGE_SKILLS,
  VERIFIER_SKILLS,
} from "./index.ts";

describe("skill registry", () => {
  it("defines the two supported categories", () => {
    assert.deepEqual(SKILL_CATEGORIES, ["Platform", "Agent"]);
  });

  it("derives platform skills from Platform knowledge entries", () => {
    assert.deepEqual(
      PLATFORM_SKILLS,
      SKILL_REGISTRY.filter(
        (entry) => entry.category === SkillCategory.PlatformKnowledge
      ).map((entry) => entry.skill)
    );
  });

  it("registers every platform knowledge skill", () => {
    assert.deepEqual(
      PLATFORM_SKILLS.map((skill) => skill.name),
      [
        "using-the-dhis2-platform",
        "using-the-capture-app",
        "using-the-app-management-app",
        "using-the-import-export-app",
        "using-the-line-listing-app",
        "using-the-metadata-management-app",
      ]
    );
  });

  it("defines explicit navigation labels", () => {
    assert.deepEqual(
      SKILL_REGISTRY.map((entry) => entry.navigationLabel),
      [
        "Screen recording",
        "Jira API",
        "Community of Practice API",
        "DHIS2 docs search",
        "DHIS2 platform",
        "Capture app",
        "App Management app",
        "Import/Export app",
        "Line Listing app",
        "Metadata Management app",
      ]
    );
  });

  it("includes explicit loading guidance in every platform skill description", () => {
    for (const skill of PLATFORM_SKILLS) {
      assert.match(skill.description, /(?:^|\. )Load this before /u);
    }
  });

  it("requires the shared platform skill for every triage task", () => {
    assert.match(
      TRIAGE_INSTRUCTIONS,
      /Before you start any ticket, load the using-the-dhis2-platform skill\./u
    );
  });

  it("gives each stage only its required skills", () => {
    assert.deepEqual(
      TRIAGE_SKILLS.map((skill) => skill.name),
      ["screen-recording", ...PLATFORM_SKILLS.map((skill) => skill.name)]
    );
    assert.deepEqual(
      VERIFIER_SKILLS.map((skill) => skill.name),
      [
        "using-the-jira-api",
        "using-the-community-of-practice-api",
        "searching-the-dhis2-docs",
      ]
    );
  });
});
