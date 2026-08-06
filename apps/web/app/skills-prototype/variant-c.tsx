"use client";

import { FileCodeIcon } from "@phosphor-icons/react";
import { Response } from "@workspace/ui/components/response";
import { Separator } from "@workspace/ui/components/separator";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import {
  entriesForCategory,
  type RegistryEntryFixture,
  SKILL_CATEGORIES,
  type SkillCategory,
  wordCount,
} from "./fixture";

const AVATAR_TONES: Record<SkillCategory, string> = {
  "Agent tooling": "bg-blue-100 text-blue-700",
  "App knowledge": "bg-emerald-100 text-emerald-700",
};

function Avatar({
  entry,
  size,
}: {
  entry: RegistryEntryFixture;
  size: "sm" | "lg";
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg font-semibold",
        AVATAR_TONES[entry.category],
        size === "sm" ? "size-7 text-xs" : "size-12 text-lg"
      )}
    >
      {entry.skill.name.charAt(0).toUpperCase()}
    </div>
  );
}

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
    <nav className="w-72 shrink-0 space-y-4 overflow-y-auto pr-5">
      <div className="flex gap-1.5">
        {SKILL_CATEGORIES.map((tab) => (
          <button
            className={cn(
              "flex-1 rounded-full border px-2 py-1.5 text-sm",
              category === tab
                ? "border-foreground bg-foreground font-medium text-background"
                : "text-muted-foreground hover:text-foreground"
            )}
            key={tab}
            onClick={() => onCategory(tab)}
            type="button"
          >
            {tab}
          </button>
        ))}
      </div>
      <div className="space-y-1.5">
        {entriesForCategory(category).map((entry) => (
          <button
            className={cn(
              "flex w-full items-center gap-3 rounded-xl border p-2.5 text-left",
              selected === entry.skill.name
                ? "border-foreground/30 bg-accent shadow-sm"
                : "border-transparent hover:bg-accent/50"
            )}
            key={entry.skill.name}
            onClick={() => onSelect(entry.skill.name)}
            type="button"
          >
            <Avatar entry={entry} size="sm" />
            <span className="font-mono text-sm">{entry.skill.name}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

function Detail({ entry }: { entry: RegistryEntryFixture }) {
  const [showFile, setShowFile] = useState<string | null>(null);
  return (
    <div className="min-w-0 flex-1 overflow-y-auto border-l pb-16 pl-8">
      <div className="max-w-2xl space-y-5 pt-4">
        <div className="flex items-center gap-4">
          <Avatar entry={entry} size="lg" />
          <h1 className="font-mono font-semibold text-xl">
            {entry.skill.name}
          </h1>
        </div>
        <p className="rounded-xl bg-muted/50 p-4 text-muted-foreground text-sm leading-relaxed">
          {entry.skill.description}
        </p>
        <dl className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border p-3">
            <dt className="text-muted-foreground text-xs">Category</dt>
            <dd className="mt-1 text-sm">{entry.category}</dd>
          </div>
          <div className="rounded-lg border p-3">
            <dt className="text-muted-foreground text-xs">Content</dt>
            <dd className="mt-1 text-sm">
              {wordCount(entry.skill.content)} words
            </dd>
          </div>
          <div className="rounded-lg border p-3">
            <dt className="text-muted-foreground text-xs">Bundled files</dt>
            <dd className="mt-1 text-sm">
              {entry.skill.files.length === 0 ? (
                "None"
              ) : (
                <button
                  className="flex items-center gap-1 hover:underline"
                  onClick={() =>
                    setShowFile(
                      showFile ? null : (entry.skill.files[0]?.path ?? null)
                    )
                  }
                  type="button"
                >
                  <FileCodeIcon />
                  {entry.skill.files.length}
                </button>
              )}
            </dd>
          </div>
        </dl>
        {showFile &&
          entry.skill.files
            .filter((file) => file.path === showFile)
            .map((file) => (
              <pre
                className="overflow-x-auto rounded-lg border bg-muted/40 p-3 text-xs"
                key={file.path}
              >
                {`// ${file.path} — ${file.lineCount} lines\n`}
                {file.excerpt}
                {"\n…"}
              </pre>
            ))}
        <Separator />
        <Response lineNumbers>{entry.skill.content}</Response>
      </div>
    </div>
  );
}

export function VariantC() {
  const [category, setCategory] = useState<SkillCategory>("App knowledge");
  const entries = entriesForCategory(category);
  const [selected, setSelected] = useState(entries[0]?.skill.name ?? "");

  function switchCategory(next: SkillCategory) {
    setCategory(next);
    setSelected(entriesForCategory(next)[0]?.skill.name ?? "");
  }

  const entry = entries.find((candidate) => candidate.skill.name === selected);

  return (
    <div className="flex h-full min-h-0">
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
