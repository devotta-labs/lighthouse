import { cn } from "@workspace/ui/lib/utils";
import {
  type Member,
  type RunStatus,
  STATUS_DOT,
  STATUS_LABEL,
  STATUS_PILL,
} from "./fixture";

export function StatusPill({
  status,
  className,
}: {
  status: RunStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-1.5 py-0.5 font-medium text-[11px]",
        STATUS_PILL[status],
        className
      )}
    >
      {status === "running" && (
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-blue-500 opacity-60" />
          <span className="relative inline-flex size-1.5 rounded-full bg-blue-500" />
        </span>
      )}
      {STATUS_LABEL[status]}
    </span>
  );
}

export function StatusDot({
  status,
  className,
}: {
  status: RunStatus;
  className?: string;
}) {
  return (
    <span
      aria-label={STATUS_LABEL[status]}
      className={cn(
        "inline-block size-1.5 shrink-0 rounded-full",
        STATUS_DOT[status],
        status === "running" && "animate-pulse",
        className
      )}
      role="img"
    />
  );
}

export function MemberMark({
  member,
  className,
}: {
  member: Member;
  className?: string;
}) {
  return (
    <span
      aria-label={member.name}
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center bg-sidebar-accent font-semibold text-[10px] text-foreground",
        className
      )}
      role="img"
      title={member.name}
    >
      {member.initials}
    </span>
  );
}

export const firstName = (member: Member) => member.name.split(" ")[0] ?? "";
