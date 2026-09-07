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
  failed: "bg-red-500",
  idle: "bg-amber-500",
  queued: "bg-muted-foreground/50",
  running: "bg-blue-500",
};

export function WorkbenchStatusDot({
  status,
  className,
}: {
  status: WorkbenchRunStatus;
  className?: string;
}) {
  return (
    <span
      aria-label={LABELS[status]}
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full",
        DOTS[status],
        (status === "queued" || status === "running") && "animate-pulse",
        className
      )}
      role="img"
    />
  );
}

export function WorkbenchStatusPill({
  status,
}: {
  status: WorkbenchRunStatus;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 border px-1.5 py-0.5 font-medium text-[11px]">
      <WorkbenchStatusDot status={status} />
      {LABELS[status]}
    </span>
  );
}
