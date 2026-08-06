import { redirect } from "next/navigation";

import { SKILL_REGISTRY, SkillCategory } from "@/lib/skills";

export default function SkillsPage() {
  const defaultSkill = SKILL_REGISTRY.find(
    (entry) => entry.category === SkillCategory.AppKnowledge
  );

  if (!defaultSkill) {
    throw new Error("The skill registry has no App knowledge skill");
  }

  redirect(`/skills/${defaultSkill.skill.name}`);
}
