import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  APP_SKILLS,
  SKILL_CATEGORIES,
  SKILL_REGISTRY,
  SkillCategory,
  TRIAGE_SKILLS,
} from "./index.ts";

describe("skill registry", () => {
  it("defines the two supported categories", () => {
    assert.deepEqual(SKILL_CATEGORIES, [
      SkillCategory.AppKnowledge,
      SkillCategory.AgentTooling,
    ]);
  });

  it("derives app skills from App knowledge entries", () => {
    assert.deepEqual(
      APP_SKILLS,
      SKILL_REGISTRY.filter(
        (entry) => entry.category === SkillCategory.AppKnowledge
      ).map((entry) => entry.skill)
    );
  });

  it("registers every app knowledge skill", () => {
    assert.deepEqual(
      APP_SKILLS.map((skill) => skill.name),
      [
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
        "Capture app",
        "App Management app",
        "Import/Export app",
        "Line Listing app",
        "Metadata Management app",
      ]
    );
  });

  it("includes explicit loading guidance in every app skill description", () => {
    for (const skill of APP_SKILLS) {
      assert.match(skill.description, /(?:^|\. )Load this before /);
    }
  });

  it("derives triage skills from every registry entry", () => {
    assert.deepEqual(
      TRIAGE_SKILLS,
      SKILL_REGISTRY.map((entry) => entry.skill)
    );
  });
});
