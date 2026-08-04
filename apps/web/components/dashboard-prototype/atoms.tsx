"use client";

import type { Doc } from "@workspace/backend/convex/_generated/dataModel";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useState } from "react";

import type { DashboardRun } from "@/components/dashboard-prototype/dashboard-data";
import { formatDuration } from "@/lib/format-duration";
import {
  type CheckVerdict,
  type OverallVerdict,
  RUN_STATUS_LABELS,
  RUN_STATUS_STYLES,
  VERDICT_DOT_STYLES,
} from "@/lib/triage/status";

export const formatDateTime = (value: number) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
  });

export const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function useTicker(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) {
      return;
    }
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

export function runDuration(run: DashboardRun, now: number): string | null {
  if (run.startedAt === undefined) {
    return null;
  }
  return formatDuration((run.finishedAt ?? now) - run.startedAt);
}

export function VerdictDot({
  verdict,
  className,
}: {
  verdict: OverallVerdict | CheckVerdict;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 shrink-0 rounded-full",
        VERDICT_DOT_STYLES[verdict],
        className
      )}
    />
  );
}

export function RunStatusPill({
  status,
  className,
}: {
  status: Doc<"triageRuns">["status"];
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-medium text-xs",
        RUN_STATUS_STYLES[status],
        className
      )}
    >
      {status === "running" && (
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-60" />
          <span className="relative inline-flex size-1.5 rounded-full bg-blue-500" />
        </span>
      )}
      {RUN_STATUS_LABELS[status]}
    </span>
  );
}

export const FEEDBACK_CATEGORY_LABELS: Record<
  Doc<"harnessFeedback">["category"],
  string
> = {
  environment: "Environment",
  instructions: "Instructions",
  tooling: "Tooling",
};
