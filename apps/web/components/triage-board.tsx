"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import { CircleNotchIcon, ClockIcon } from "@phosphor-icons/react";
import type { api } from "@workspace/backend/convex/_generated/api";
import type { Doc } from "@workspace/backend/convex/_generated/dataModel";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@workspace/ui/components/avatar";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import type { Preloaded } from "convex/react";
import Link from "next/link";
import { useMemo } from "react";

import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import {
  type BoardParticipant,
  type DisplayParticipant,
  splitParticipants,
} from "@/lib/triage/participants";
import { TICKET_STATUS_LABELS } from "@/lib/triage/status";

type TicketStatus = Doc<"tickets">["status"];
type BoardTicket = Doc<"tickets"> & {
  harness: ExecutionHarnessProvider | null;
  participants: BoardParticipant[];
};

interface Column {
  dot: string;
  key: string;
  label: string;
  statuses: TicketStatus[];
}

const COLUMNS: Column[] = [
  {
    dot: "bg-muted-foreground/40",
    key: "open",
    label: "Open",
    statuses: ["open"],
  },
  {
    dot: "bg-blue-500",
    key: "inProgress",
    label: "In progress",
    statuses: ["queued", "triaging"],
  },
  {
    dot: "bg-amber-500",
    key: "needsReview",
    label: "Needs review",
    statuses: ["failed", "needsHuman", "notReproducible", "reproduced"],
  },
  {
    dot: "bg-muted-foreground/40",
    key: "done",
    label: "Done",
    statuses: ["closed"],
  },
];

const STATUS_BADGE_STYLES: Partial<Record<TicketStatus, string>> = {
  failed: "bg-red-500/10 text-red-600",
  needsHuman: "bg-amber-500/10 text-amber-600",
  notReproducible: "bg-muted text-muted-foreground",
  reproduced: "bg-emerald-500/10 text-emerald-600",
};

const byNewestStatusChange = (a: BoardTicket, b: BoardTicket) =>
  (b.statusChangedAt ?? b._creationTime) -
  (a.statusChangedAt ?? a._creationTime);

const byActiveRunThenNewestStatusChange = (a: BoardTicket, b: BoardTicket) => {
  const activeRunOrder =
    Number(b.status === "triaging") - Number(a.status === "triaging");
  return activeRunOrder || byNewestStatusChange(a, b);
};

function ProgressIcon({ status }: { status: TicketStatus }) {
  if (status === "triaging") {
    return (
      <CircleNotchIcon
        aria-label="Running"
        className="size-3.5 animate-spin text-blue-500"
      />
    );
  }
  if (status === "queued") {
    return (
      <ClockIcon
        aria-label="Queued"
        className="size-3.5 text-muted-foreground"
      />
    );
  }
  return null;
}

function StatusBadge({ status }: { status: TicketStatus }) {
  const style = STATUS_BADGE_STYLES[status];
  if (!style) {
    return null;
  }
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 font-medium text-[11px]",
        style
      )}
    >
      {TICKET_STATUS_LABELS[status]}
    </span>
  );
}

function ParticipantAvatar({
  participant,
}: {
  participant: DisplayParticipant;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={participant.name}
        render={
          <Avatar size="sm">
            <AvatarFallback>{participant.initials}</AvatarFallback>
          </Avatar>
        }
      />
      <TooltipContent>{participant.name}</TooltipContent>
    </Tooltip>
  );
}

function ParticipantAvatars({
  participants,
}: {
  participants: BoardParticipant[];
}) {
  const { visible, hidden } = splitParticipants(participants);
  if (visible.length === 0) {
    return null;
  }

  return (
    <TooltipProvider>
      <AvatarGroup>
        {visible.map((participant) => (
          <ParticipantAvatar
            key={participant.userId}
            participant={participant}
          />
        ))}
        {hidden.length > 0 && (
          <Tooltip>
            <TooltipTrigger
              aria-label={`${hidden.length} more participants`}
              render={
                <AvatarGroupCount>{`+${hidden.length}`}</AvatarGroupCount>
              }
            />
            <TooltipContent>
              {hidden.map((participant) => participant.name).join(", ")}
            </TooltipContent>
          </Tooltip>
        )}
      </AvatarGroup>
    </TooltipProvider>
  );
}

function CardFooter({
  participants,
  status,
}: {
  participants: BoardParticipant[];
  status: TicketStatus | null;
}) {
  const hasBadge = status !== null && status in STATUS_BADGE_STYLES;
  const hasParticipants = participants.length > 0;
  if (!(hasBadge || hasParticipants)) {
    return null;
  }
  return (
    <div className="mt-2 flex items-center justify-between gap-2">
      {status && <StatusBadge status={status} />}
      <div className="ml-auto">
        <ParticipantAvatars participants={participants} />
      </div>
    </div>
  );
}

function TicketCard({
  showProgressIcon,
  showStatusBadge,
  ticket,
}: {
  showProgressIcon: boolean;
  showStatusBadge: boolean;
  ticket: BoardTicket;
}) {
  return (
    <Link
      className="block w-full rounded-md border bg-card p-3 text-left transition-colors hover:border-muted-foreground/30"
      href={`/triage/${ticket.jiraKey}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="font-mono text-muted-foreground text-xs">
          {ticket.jiraKey}
        </div>
        <div className="flex items-center gap-1.5">
          {ticket.harness && (
            <span
              aria-label={HARNESS_LABELS[ticket.harness]}
              role="img"
              title={HARNESS_LABELS[ticket.harness]}
            >
              <HarnessIcon
                className="size-3.5 text-muted-foreground"
                provider={ticket.harness}
              />
            </span>
          )}
          {showProgressIcon && <ProgressIcon status={ticket.status} />}
        </div>
      </div>
      <div className="mt-1 line-clamp-3 min-w-0 break-words font-medium text-sm leading-snug">
        {ticket.summary}
      </div>
      <CardFooter
        participants={ticket.participants}
        status={showStatusBadge ? ticket.status : null}
      />
    </Link>
  );
}

function BoardColumn({
  column,
  tickets,
  isPending,
}: {
  column: Column;
  tickets: BoardTicket[];
  isPending: boolean;
}) {
  return (
    <div className="flex min-h-0 min-w-56 flex-1 shrink-0 basis-0 flex-col rounded-lg bg-muted/50">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className={cn("size-2 rounded-full", column.dot)} />
        <span className="font-medium text-sm">{column.label}</span>
        {isPending ? (
          <Skeleton className="ml-auto h-3 w-4 rounded-md" />
        ) : (
          <span className="ml-auto text-muted-foreground text-xs tabular-nums">
            {tickets.length}
          </span>
        )}
      </div>
      <div className="scroll-fade-b flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {isPending ? (
          <Skeleton className="flex-1 rounded-md" />
        ) : (
          tickets.map((ticket) => (
            <TicketCard
              key={ticket._id}
              showProgressIcon={column.key === "inProgress"}
              showStatusBadge={column.key === "needsReview"}
              ticket={ticket}
            />
          ))
        )}
      </div>
    </div>
  );
}

function Board({ tickets }: { tickets: BoardTicket[] | null }) {
  const isPending = tickets === null;
  const ticketsByColumn = useMemo(
    () =>
      new Map(
        COLUMNS.map((column) => [
          column.key,
          (tickets ?? [])
            .filter((ticket) => column.statuses.includes(ticket.status))
            .sort(
              column.key === "inProgress"
                ? byActiveRunThenNewestStatusChange
                : byNewestStatusChange
            ),
        ])
      ),
    [tickets]
  );

  return (
    <div className="flex h-full flex-col gap-3">
      <p className="text-muted-foreground text-sm">
        {isPending ? "Loading tickets…" : `${tickets?.length ?? 0} tickets`}
      </p>
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-2">
        {COLUMNS.map((column) => (
          <BoardColumn
            column={column}
            isPending={isPending}
            key={column.key}
            tickets={ticketsByColumn.get(column.key) ?? []}
          />
        ))}
      </div>
    </div>
  );
}

export function TriageBoard({
  preloadedTickets,
}: {
  preloadedTickets: Preloaded<typeof api.tickets.board>;
}) {
  const tickets = usePreloadedAuthQuery(preloadedTickets);
  return <Board tickets={tickets} />;
}

export function TriageBoardSkeleton() {
  return <Board tickets={null} />;
}
