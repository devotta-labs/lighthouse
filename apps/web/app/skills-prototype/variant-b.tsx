"use client";

import { FileCodeIcon, FileTextIcon } from "@phosphor-icons/react";
import { Response } from "@workspace/ui/components/response";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import {
  entriesForCategory,
  type RegistryEntryFixture,
  SKILL_CATEGORIES,
  type SkillCategory,
  wordCount,
} from "./fixture";

function Rail({
  category,
  onCategory,
  selected,
  onSelect,
}: {
  category: SkillCategory;
  onCategory: (category: SkillCategory) => void;
  selected: string;
  onSelect: (name: string) => void;
}) {
  return (
    <nav className="w-56 shrink-0 overflow-y-auto border-r bg-muted/30">
      <div className="flex gap-1 border-b p-1.5">
        {SKILL_CATEGORIES.map((tab) => (
          <button
            className={cn(
              "flex-1 rounded px-1.5 py-1 text-xs",
              category === tab
                ? "bg-background font-medium shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
            key={tab}
            onClick={() => onCategory(tab)}
            type="button"
          >
            {tab}
            <span className="ml-1 text-muted-foreground">
              {entriesForCategory(tab).length}
            </span>
          </button>
        ))}
      </div>
      <div className="py-1.5">
        {entriesForCategory(category).map((entry) => (
          <button
            className={cn(
              "flex w-full items-center gap-1.5 px-3 py-1 text-left font-mono text-xs",
              selected === entry.skill.name
                ? "bg-accent"
                : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
            )}
            key={entry.skill.name}
            onClick={() => onSelect(entry.skill.name)}
            type="button"
          >
            <FileTextIcon className="shrink-0" />
            {entry.skill.name}
          </button>
        ))}
      </div>
    </nav>
  );
}

function Detail({ entry }: { entry: RegistryEntryFixture }) {
  const [openTab, setOpenTab] = useState("content");
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex shrink-0 items-baseline justify-between gap-4 border-b px-5 py-3">
        <h1 className="truncate font-mono font-semibold text-sm">
          {entry.skill.name}
        </h1>
        <p className="shrink-0 text-muted-foreground text-xs">
          {entry.category} · {wordCount(entry.skill.content)} words
          {entry.skill.files.length > 0 &&
            ` · ${entry.skill.files.length} bundled`}
        </p>
      </div>
      <p className="shrink-0 border-b bg-muted/30 px-5 py-3 text-muted-foreground text-sm leading-relaxed">
        {entry.skill.description}
      </p>
      <div className="flex shrink-0 gap-0.5 border-b px-5 pt-2">
        <button
          className={cn(
            "rounded-t border border-b-0 px-3 py-1.5 font-mono text-xs",
            openTab === "content"
              ? "bg-background"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
          onClick={() => setOpenTab("content")}
          type="button"
        >
          SKILL.md
        </button>
        {entry.skill.files.map((file) => (
          <button
            className={cn(
              "flex items-center gap-1.5 rounded-t border border-b-0 px-3 py-1.5 font-mono text-xs",
              openTab === file.path
                ? "bg-background"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
            key={file.path}
            onClick={() => setOpenTab(file.path)}
            type="button"
          >
            <FileCodeIcon />
            {file.path.split("/").at(-1)}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-16">
        {openTab === "content" ? (
          <div className="max-w-2xl">
            <Response lineNumbers>{entry.skill.content}</Response>
          </div>
        ) : (
          <pre className="overflow-x-auto rounded border bg-muted/40 p-4 text-xs">
            {entry.skill.files.find((file) => file.path === openTab)?.excerpt}
            {"\n… (excerpt — full file ships with the skill)"}
          </pre>
        )}
      </div>
    </div>
  );
}

export function VariantB() {
  const [category, setCategory] = useState<SkillCategory>("App knowledge");
  const entries = entriesForCategory(category);
  const [selected, setSelected] = useState(entries[0]?.skill.name ?? "");

  function switchCategory(next: SkillCategory) {
    setCategory(next);
    setSelected(entriesForCategory(next)[0]?.skill.name ?? "");
  }

  const entry = entries.find((candidate) => candidate.skill.name === selected);

  return (
    <div className="flex h-full min-h-0 overflow-hidden rounded-lg border">
      <Rail
        category={category}
        onCategory={switchCategory}
        onSelect={setSelected}
        selected={selected}
      />
      {entry && <Detail entry={entry} key={entry.skill.name} />}
    </div>
  );
}
