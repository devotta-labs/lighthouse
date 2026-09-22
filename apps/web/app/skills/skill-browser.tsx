"use client";

import { FileCodeIcon } from "@phosphor-icons/react";
import { Response } from "@workspace/ui/components/response";
import { Separator } from "@workspace/ui/components/separator";
import { cn } from "@workspace/ui/lib/utils";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

const HEADING_PATTERN = /^##\s+(?<heading>.+?)\s*#*\s*$/gmu;

const LEADING_TITLE_PATTERN = /^#\s+.+(?:\r?\n|$)/u;

interface SkillFileView {
  excerpt: string;
  lineCount: number;
  path: string;
  truncated: boolean;
}

export interface SkillView {
  category: string;
  content: string;
  description: string;
  files: SkillFileView[];
  name: string;
  navigationLabel: string;
}

interface Heading {
  id: string;
  label: string;
}

const humanize = (slug: string): string => {
  const words = slug.replaceAll("-", " ");

  return words.charAt(0).toUpperCase() + words.slice(1);
};

const headingsOf = (content: string): Heading[] =>
  [...content.matchAll(HEADING_PATTERN)].map((match, index) => ({
    id: `${index}-${match[1] ?? "section"}`,
    label: match[1] ?? "",
  }));

const bodyOf = (content: string): string => {
  const leadingTitle = content.match(LEADING_TITLE_PATTERN);

  if (!leadingTitle) {
    return content;
  }

  return content.slice(leadingTitle[0].length).trimStart();
};

const sectionHeadings = (content: HTMLElement | null): HTMLHeadingElement[] => [
  ...(content?.querySelectorAll("h2") ?? []),
];

const SkillRail = ({
  categories,
  selectedSkill,
  skills,
}: {
  categories: readonly string[];
  selectedSkill: SkillView;
  skills: SkillView[];
}) => {
  const skillsInCategory = skills.filter(
    (skill) => skill.category === selectedSkill.category
  );

  return (
    <nav aria-label="Skills" className="w-60 shrink-0 overflow-y-auto border-r">
      <div className="flex border-b">
        {categories.map((category) => {
          const firstSkill = skills.find(
            (skill) => skill.category === category
          );

          const isActive = selectedSkill.category === category;

          if (!firstSkill) {
            return null;
          }

          return (
            <Link
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "-mb-px flex-1 border-b-2 px-2 py-2.5 text-center text-sm",
                isActive
                  ? "border-foreground font-medium"
                  : "text-muted-foreground hover:text-foreground border-transparent"
              )}
              href={`/skills/${firstSkill.name}`}
              key={category}
            >
              {category}
            </Link>
          );
        })}
      </div>
      <div className="space-y-0.5 py-3 pr-4">
        {skillsInCategory.map((skill) => {
          const isActive = selectedSkill.name === skill.name;

          return (
            <Link
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "block rounded-r-md border-l-2 px-3 py-1.5 text-sm",
                isActive
                  ? "border-foreground bg-accent/60 font-medium"
                  : "text-muted-foreground hover:text-foreground border-transparent"
              )}
              href={`/skills/${skill.name}`}
              key={skill.name}
            >
              {skill.navigationLabel}
            </Link>
          );
        })}
      </div>
    </nav>
  );
};

const SkillDetail = ({ skill }: { skill: SkillView }) => {
  const [expandedFile, setExpandedFile] = useState<string | null>(null);
  const [activeHeading, setActiveHeading] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const body = useMemo(() => bodyOf(skill.content), [skill.content]);
  const headings = useMemo(() => headingsOf(body), [body]);

  const jumpTo = (index: number) => {
    sectionHeadings(contentRef.current)[index]?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  useEffect(() => {
    const container = scrollRef.current;

    if (!container) {
      return;
    }

    const updateActiveHeading = (scrollContainer: HTMLDivElement) => {
      const elements = sectionHeadings(contentRef.current);

      const scrolledToEnd =
        scrollContainer.scrollTop + scrollContainer.clientHeight >=
        scrollContainer.scrollHeight - 4;

      if (scrolledToEnd) {
        setActiveHeading(headings.at(-1)?.id ?? null);

        return;
      }

      const containerTop = scrollContainer.getBoundingClientRect().top;
      let current: string | null = null;

      for (const [index, element] of elements.entries()) {
        if (element.getBoundingClientRect().top - containerTop <= 32) {
          current = headings[index]?.id ?? null;
        }
      }

      setActiveHeading(current);
    };

    const handleScroll = () => updateActiveHeading(container);
    handleScroll();

    const observer = new IntersectionObserver(handleScroll, {
      root: container,
      rootMargin: "-32px 0px -70% 0px",
      threshold: [0, 1],
    });

    for (const heading of sectionHeadings(contentRef.current)) {
      observer.observe(heading);
    }

    return () => observer.disconnect();
  }, [headings, setActiveHeading, contentRef, scrollRef]);

  return (
    <div
      className="flex min-w-0 flex-1 items-start gap-8 overflow-y-auto pl-8"
      ref={scrollRef}
    >
      <div className="max-w-2xl min-w-0 flex-1 pb-24" ref={contentRef}>
        <div className="space-y-3 pt-4">
          <h1 className="text-2xl font-semibold tracking-tight">
            {humanize(skill.name)}
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {skill.description}
          </p>
          {skill.files.map((file) => {
            const contentId =
              `skill-file-${skill.name}-${file.path}`.replaceAll(
                /[^a-zA-Z0-9_-]/gu,
                "-"
              );

            const isExpanded = expandedFile === file.path;

            return (
              <div key={file.path}>
                <button
                  aria-controls={contentId}
                  aria-expanded={isExpanded}
                  className="hover:bg-accent inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs"
                  onClick={() => setExpandedFile(isExpanded ? null : file.path)}
                  type="button"
                >
                  <FileCodeIcon aria-hidden />
                  <span className="font-mono">{file.path}</span>
                  <span className="text-muted-foreground">
                    · {file.lineCount} lines
                  </span>
                </button>
                {isExpanded && (
                  <pre
                    className="bg-muted/40 mt-2 overflow-x-auto rounded border p-3 text-xs"
                    id={contentId}
                  >
                    {file.excerpt}
                    {file.truncated ? "\n…" : ""}
                  </pre>
                )}
              </div>
            );
          })}
        </div>
        <Separator className="my-6" />
        <Response lineNumbers>{body}</Response>
      </div>
      {headings.length > 0 && (
        <aside className="sticky top-0 hidden w-48 shrink-0 self-start pt-4 xl:block">
          <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">
            On this page
          </p>
          <ul className="space-y-0.5 border-l">
            {headings.map((heading, index) => (
              <li key={heading.id}>
                <button
                  className={cn(
                    "-ml-px block w-full border-l-2 py-1 pl-3 text-left text-xs",
                    activeHeading === heading.id
                      ? "border-foreground text-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground border-transparent"
                  )}
                  onClick={() => jumpTo(index)}
                  type="button"
                >
                  {heading.label}
                </button>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
};

export const SkillBrowser = ({
  categories,
  selectedSkill,
  skills,
}: {
  categories: readonly string[];
  selectedSkill: SkillView;
  skills: SkillView[];
}) => (
  <div className="flex h-full min-h-0">
    <SkillRail
      categories={categories}
      selectedSkill={selectedSkill}
      skills={skills}
    />
    <SkillDetail key={selectedSkill.name} skill={selectedSkill} />
  </div>
);
