import { notFound } from "next/navigation";

import { AppShell } from "@/components/app-shell";
import { SKILL_CATEGORIES, SKILL_REGISTRY } from "@/lib/skills";

import type { SkillView } from "../skill-browser";
import { SkillBrowser } from "../skill-browser";

const FILE_EXCERPT_LINES = 30;

const lineCount = (content: string): number => {
  const withoutTrailingNewline = content.endsWith("\n")
    ? content.slice(0, -1)
    : content;

  return withoutTrailingNewline.split(/\r?\n/u).length;
};

const toSkillView = (entry: (typeof SKILL_REGISTRY)[number]): SkillView => ({
  category: entry.category,
  content: entry.skill.content,
  description: entry.skill.description,
  files: (entry.skill.files ?? []).map((file) => {
    const lines = file.content.split(/\r?\n/u);

    return {
      excerpt: lines.slice(0, FILE_EXCERPT_LINES).join("\n"),
      lineCount: lineCount(file.content),
      path: file.path,
      truncated: lines.length > FILE_EXCERPT_LINES,
    };
  }),
  name: entry.skill.name,
  navigationLabel: entry.navigationLabel,
});

const SkillPage = async ({ params }: { params: Promise<{ name: string }> }) => {
  const { name } = await params;

  const selectedEntry = SKILL_REGISTRY.find(
    (entry) => entry.skill.name === name
  );

  if (!selectedEntry) {
    notFound();
  }

  const skills = SKILL_REGISTRY.map(toSkillView);
  const selectedSkill = toSkillView(selectedEntry);

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { label: "Skills" },
      ]}
      flush
    >
      <SkillBrowser
        categories={SKILL_CATEGORIES}
        selectedSkill={selectedSkill}
        skills={skills}
      />
    </AppShell>
  );
};

export default SkillPage;
