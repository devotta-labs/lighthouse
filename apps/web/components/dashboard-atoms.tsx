"use client";

import type { Doc } from "@workspace/backend/convex/_generated/dataModel";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect, useState } from "react";

import type { CheckVerdict, OverallVerdict } from "@/lib/triage/status";
import {
  RUN_STATUS_LABELS,
  RUN_STATUS_STYLES,
  VERDICT_DOT_STYLES,
} from "@/lib/triage/status";

export const useTicker = (active: boolean): number => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active) {
      return;
    }

    const intervalId = setInterval(() => setNow(Date.now()), 1000);

    return () => clearInterval(intervalId);
  }, [active]);

  return now;
};

export const VerdictDot = ({
  verdict,
  className,
}: {
  verdict: OverallVerdict | CheckVerdict;
  className?: string;
}) => (
  <span
    aria-hidden="true"
    className={cn(
      "size-2 shrink-0 rounded-full",
      VERDICT_DOT_STYLES[verdict],
      className
    )}
  />
);

export const RunStatusPill = ({
  status,
  className,
}: {
  status: Doc<"triageRuns">["status"];
  className?: string;
}) => {
  const isPulsing = status === "running" || status === "cancelling";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium",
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
};
