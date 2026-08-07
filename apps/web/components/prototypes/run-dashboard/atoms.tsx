"use client";

import { FileIcon, ImageIcon } from "@phosphor-icons/react";
import { cn } from "@workspace/ui/lib/utils";
import { motion } from "motion/react";
import { toast } from "sonner";

import type {
  MockArtifact,
  MockDuplicate,
  MockVerdict,
  StageStatus,
} from "@/components/prototypes/run-dashboard/mock-run";

export const fakeNav =
  (href: string) => (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault();
    event.stopPropagation();
    toast.info(`Would navigate to ${href}`);
  };

export const stageHref = (
  jiraKey: string,
  stage: "verifier" | "triage"
): string => `/triage/${jiraKey}/runs/proto-run-1/${stage}`;

export function QuietLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a
      className={cn(
        "text-muted-foreground text-xs underline decoration-border underline-offset-2 transition-colors hover:text-foreground",
        className
      )}
      href={href}
      onClick={fakeNav(href)}
    >
      {children}
    </a>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <motion.svg
      animate={{ rotate: 360 }}
      className={cn("size-2.5 text-muted-foreground", className)}
      transition={{
        duration: 2,
        ease: "linear",
        repeat: Number.POSITIVE_INFINITY,
      }}
      viewBox="0 0 16 16"
    >
      <title>Running</title>
      <circle
        cx="8"
        cy="8"
        fill="none"
        r="6.25"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2"
      />
      <path
        d="M8 1.75 A 6.25 6.25 0 0 1 14.25 8"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </motion.svg>
  );
}

export function StageDot({ status }: { status: StageStatus }) {
  if (status === "running") {
    return <Spinner />;
  }
  return (
    <span
      className={cn(
        "size-1.5 rounded-full",
        status === "succeeded" && "bg-foreground",
        status === "failed" && "bg-red-600",
        status === "skipped" && "bg-border",
        status === "pending" && "bg-transparent ring-1 ring-border"
      )}
    />
  );
}

export function GateChip({ gate }: { gate: MockVerdict["gate"] }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 font-medium text-xs",
        gate === "passed"
          ? "bg-muted text-muted-foreground"
          : "bg-amber-500/10 text-amber-700 dark:text-amber-500"
      )}
    >
      {gate === "passed" ? "Passed" : "Not enough information"}
    </span>
  );
}

const CONFIDENCE_STYLES: Record<MockDuplicate["confidence"], string> = {
  high: "bg-amber-500/10 text-amber-700 dark:text-amber-500",
  low: "bg-muted text-muted-foreground/70",
  medium: "bg-muted text-muted-foreground",
};

export function ConfidenceBadge({
  confidence,
}: {
  confidence: MockDuplicate["confidence"];
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-1.5 py-0.5 font-medium text-[10px] uppercase tracking-wide",
        CONFIDENCE_STYLES[confidence]
      )}
    >
      {confidence}
    </span>
  );
}

export function DuplicateItem({ duplicate }: { duplicate: MockDuplicate }) {
  return (
    <div className="space-y-1 py-2">
      <div className="flex items-start gap-2">
        <ConfidenceBadge confidence={duplicate.confidence} />
        <QuietLink className="min-w-0 text-foreground" href={duplicate.url}>
          {duplicate.title}
        </QuietLink>
      </div>
      <p className="text-muted-foreground text-xs leading-relaxed">
        {duplicate.rationale}
      </p>
      {duplicate.snippet && (
        <p className="border-l-2 pl-2 text-muted-foreground/70 text-xs italic leading-relaxed">
          {duplicate.snippet}
        </p>
      )}
    </div>
  );
}

export function SourceList({ sources }: { sources: MockVerdict["sources"] }) {
  if (sources.length === 0) {
    return null;
  }
  return (
    <div className="space-y-1">
      {sources.map((source) => (
        <p className="text-xs" key={source.url}>
          <QuietLink href={source.url}>{source.title}</QuietLink>
        </p>
      ))}
    </div>
  );
}

export function ArtifactChip({ artifact }: { artifact: MockArtifact }) {
  if (artifact.kind === "image") {
    return (
      <button
        className="group w-36 text-left"
        onClick={fakeNav(`/artifacts/${artifact.displayName}`)}
        type="button"
      >
        <div className="flex h-20 w-full items-center justify-center rounded-md border bg-muted/60 transition-opacity group-hover:opacity-80">
          <ImageIcon className="size-5 text-muted-foreground/50" />
        </div>
        <div className="mt-1 truncate text-muted-foreground text-xs">
          {artifact.displayName}
        </div>
      </button>
    );
  }
  return (
    <button
      className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors hover:bg-muted/40"
      onClick={fakeNav(`/artifacts/${artifact.displayName}`)}
      type="button"
    >
      <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="max-w-40 truncate">{artifact.displayName}</span>
    </button>
  );
}
