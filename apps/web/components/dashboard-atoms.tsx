"use client";

import type { Doc } from "@workspace/backend/convex/_generated/dataModel";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useState } from "react";

import { formatDuration } from "@/lib/format-duration";
import {
  type CheckVerdict,
  type OverallVerdict,
  RUN_STATUS_LABELS,
  RUN_STATUS_STYLES,
  VERDICT_DOT_STYLES,
} from "@/lib/triage/status";

export const formatDateTime = (value: number): string =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
  });

export const formatDate = (value: string): string =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function useTicker(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) {
      return;
    }
    const intervalId = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(intervalId);
  }, [active]);

  return now;
}

export const runDuration = (
  run: Pick<Doc<"triageRuns">, "finishedAt" | "startedAt">,
  now: number
): string | null => {
  if (run.startedAt === undefined) {
    return null;
  }
  return formatDuration((run.finishedAt ?? now) - run.startedAt);
};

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
  const isPulsing = status === "running" || status === "cancelling";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 font-medium text-xs",
        RUN_STATUS_STYLES[status],
        className
      )}
    >
      {isPulsing && (
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-50" />
          <span className="relative inline-flex size-1.5 rounded-full bg-current" />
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
