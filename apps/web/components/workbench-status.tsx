import type { Doc } from "@workspace/backend/convex/_generated/dataModel";
import { cn } from "@workspace/ui/lib/utils";

export type WorkbenchRunStatus = Doc<"workbenchRuns">["status"];

const LABELS: Record<WorkbenchRunStatus, string> = {
  ended: "Ended",
  failed: "Failed",
  idle: "Idle",
  queued: "Queued",
  running: "Running",
};

const DOTS: Record<WorkbenchRunStatus, string> = {
  ended: "bg-muted-foreground/50",
  failed: "bg-destructive",
  idle: "bg-warning",
  queued: "bg-muted-foreground/50",
  running: "bg-blue-500",
};

export const WorkbenchStatusDot = ({
  status,
  className,
}: {
  status: WorkbenchRunStatus;
  className?: string;
}) => (
  <output
    aria-label={LABELS[status]}
    className={cn(
      "inline-block size-1.5 shrink-0 rounded-full",
      DOTS[status],
      (status === "queued" || status === "running") && "animate-pulse",
      className
    )}
  />
);

export const WorkbenchStatusPill = ({
  status,
}: {
  status: WorkbenchRunStatus;
}) => (
  <span className="inline-flex items-center gap-1.5 border px-1.5 py-0.5 text-xs font-medium">
    <WorkbenchStatusDot status={status} />
    {LABELS[status]}
  </span>
);
