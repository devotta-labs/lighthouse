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

  it("derives triage skills from every registry entry", () => {
    assert.deepEqual(
      TRIAGE_SKILLS,
      SKILL_REGISTRY.map((entry) => entry.skill)
    );
  });
});
