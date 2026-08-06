"use client";

import { FileCodeIcon } from "@phosphor-icons/react";
import { Response } from "@workspace/ui/components/response";
import { Separator } from "@workspace/ui/components/separator";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useRef, useState } from "react";
import {
  entriesForCategory,
  type RegistryEntryFixture,
  SKILL_CATEGORIES,
  type SkillCategory,
} from "./fixture";

const HEADING_PATTERN = /^## (.+)$/gm;

function humanize(slug: string): string {
  const words = slug.split("-").join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function headingsOf(content: string): string[] {
  return [...content.matchAll(HEADING_PATTERN)].map((match) => match[1] ?? "");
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
    <nav className="w-60 shrink-0 overflow-y-auto border-r">
      <div className="flex border-b">
        {SKILL_CATEGORIES.map((tab) => (
          <button
            className={cn(
              "-mb-px flex-1 border-b-2 px-2 py-2.5 text-sm",
              category === tab
                ? "border-foreground font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
            key={tab}
            onClick={() => onCategory(tab)}
            type="button"
          >
            {tab}
          </button>
        ))}
      </div>
      <div className="space-y-0.5 py-3 pr-4">
        {entriesForCategory(category).map((entry) => (
          <button
            className={cn(
              "block w-full rounded-r-md border-l-2 px-3 py-1.5 text-left text-sm",
              selected === entry.skill.name
                ? "border-foreground bg-accent/60 font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
            key={entry.skill.name}
            onClick={() => onSelect(entry.skill.name)}
            type="button"
          >
            {humanize(entry.skill.name)}
          </button>
        ))}
      </div>
    </nav>
  );
}

function sectionHeadings(content: HTMLElement | null): HTMLHeadingElement[] {
  return [...(content?.querySelectorAll("h2") ?? [])] as HTMLHeadingElement[];
}

function Detail({ entry }: { entry: RegistryEntryFixture }) {
  const [showFile, setShowFile] = useState<string | null>(null);
  const [activeHeading, setActiveHeading] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const headings = headingsOf(entry.skill.content);

  function jumpTo(heading: string) {
    const target = sectionHeadings(contentRef.current).find(
      (element) => element.textContent?.trim() === heading
    );
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) {
      return;
    }
    function updateActiveHeading() {
      if (!container) {
        return;
      }
      const elements = sectionHeadings(contentRef.current);
      const scrolledToEnd =
        container.scrollTop + container.clientHeight >=
        container.scrollHeight - 4;
      if (scrolledToEnd) {
        setActiveHeading(elements.at(-1)?.textContent?.trim() ?? null);
        return;
      }
      const containerTop = container.getBoundingClientRect().top;
      let current: string | null = null;
      for (const element of elements) {
        if (element.getBoundingClientRect().top - containerTop <= 32) {
          current = element.textContent?.trim() ?? null;
        }
      }
      setActiveHeading(current);
    }
    updateActiveHeading();
    container.addEventListener("scroll", updateActiveHeading, {
      passive: true,
    });
    return () => container.removeEventListener("scroll", updateActiveHeading);
  }, []);

  return (
    <div
      className="flex min-w-0 flex-1 gap-8 overflow-y-auto pb-16 pl-8"
      ref={scrollRef}
    >
      <div className="min-w-0 max-w-2xl flex-1" ref={contentRef}>
        <div className="space-y-3 pt-4">
          <p className="font-mono text-muted-foreground text-xs">
            {entry.skill.name}
          </p>
          <h1 className="font-semibold text-2xl tracking-tight">
            {humanize(entry.skill.name)}
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {entry.skill.description}
          </p>
          {entry.skill.files.map((file) => (
            <div key={file.path}>
              <button
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs hover:bg-accent"
                onClick={() =>
                  setShowFile(showFile === file.path ? null : file.path)
                }
                type="button"
              >
                <FileCodeIcon />
                <span className="font-mono">{file.path}</span>
                <span className="text-muted-foreground">
                  · {file.lineCount} lines
                </span>
              </button>
              {showFile === file.path && (
                <pre className="mt-2 overflow-x-auto rounded border bg-muted/40 p-3 text-xs">
                  {file.excerpt}
                  {"\n…"}
                </pre>
              )}
            </div>
          ))}
        </div>
        <Separator className="my-6" />
        <Response lineNumbers>{entry.skill.content}</Response>
      </div>
      {headings.length > 0 && (
        <aside className="sticky top-0 hidden w-48 shrink-0 self-start pt-4 xl:block">
          <p className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wide">
            On this page
          </p>
          <ul className="space-y-0.5 border-l">
            {headings.map((heading) => (
              <li key={heading}>
                <button
                  className={cn(
                    "-ml-px block w-full border-l-2 py-1 pl-3 text-left text-xs",
                    activeHeading === heading
                      ? "border-foreground font-medium text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  )}
                  onClick={() => jumpTo(heading)}
                  type="button"
                >
                  {heading}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}

export function VariantA() {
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
