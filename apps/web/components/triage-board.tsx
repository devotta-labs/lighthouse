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

import { HarnessIcon } from "@/components/harness-icon";
import { HARNESS_LABELS } from "@/components/harness-labels";
import type {
  BoardParticipant,
  DisplayParticipant,
} from "@/lib/triage/participants";
import { splitParticipants } from "@/lib/triage/participants";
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
    dot: "bg-warning",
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
  failed: "bg-destructive/10 text-destructive",
  needsHuman: "bg-warning/10 text-warning",
  notReproducible: "bg-muted text-muted-foreground",
  reproduced: "bg-emerald-500/10 text-success",
};

const byNewestStatusChange = (a: BoardTicket, b: BoardTicket) =>
  (b.statusChangedAt ?? b._creationTime) -
  (a.statusChangedAt ?? a._creationTime);

const byActiveRunThenNewestStatusChange = (a: BoardTicket, b: BoardTicket) => {
  const activeRunOrder =
    Number(b.status === "triaging") - Number(a.status === "triaging");

  return activeRunOrder || byNewestStatusChange(a, b);
};

const ProgressIcon = ({ status }: { status: TicketStatus }) => {
  if (status === "triaging") {
    return (
      <CircleNotchIcon
        aria-label="Running"
        className="text-info size-3.5 animate-spin"
      />
    );
  }

  if (status === "queued") {
    return (
      <ClockIcon
        aria-label="Queued"
        className="text-muted-foreground size-3.5"
      />
    );
  }

  return null;
};

const StatusBadge = ({ status }: { status: TicketStatus }) => {
  const style = STATUS_BADGE_STYLES[status];

  if (!style) {
    return null;
  }

  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2 py-0.5 text-xs font-medium",
        style
      )}
    >
      {TICKET_STATUS_LABELS[status]}
    </span>
  );
};

const ParticipantAvatar = ({
  participant,
}: {
  participant: DisplayParticipant;
}) => (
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

const ParticipantAvatars = ({
  participants,
}: {
  participants: BoardParticipant[];
}) => {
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
};

const CardFooter = ({
  participants,
  status,
}: {
  participants: BoardParticipant[];
  status: TicketStatus | null;
}) => {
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
};

const TicketCard = ({
  showProgressIcon,
  showStatusBadge,
  ticket,
}: {
  showProgressIcon: boolean;
  showStatusBadge: boolean;
  ticket: BoardTicket;
}) => (
  <Link
    className="bg-card hover:border-muted-foreground/30 block w-full rounded-md border p-3 text-left transition-colors"
    href={`/triage/${ticket.jiraKey}`}
  >
    <div className="flex items-center justify-between gap-2">
      <div className="text-muted-foreground font-mono text-xs">
        {ticket.jiraKey}
      </div>
      <div className="flex items-center gap-1.5">
        {ticket.harness && (
          <span>
            <HarnessIcon
              label={HARNESS_LABELS[ticket.harness]}
              className="text-muted-foreground size-3.5"
              provider={ticket.harness}
            />
          </span>
        )}
        {showProgressIcon && <ProgressIcon status={ticket.status} />}
      </div>
    </div>
    <div className="mt-1 line-clamp-3 min-w-0 text-sm leading-snug font-medium break-words">
      {ticket.summary}
    </div>
    <CardFooter
      participants={ticket.participants}
      status={showStatusBadge ? ticket.status : null}
    />
  </Link>
);

const BoardColumn = ({
  column,
  tickets,
  isPending,
}: {
  column: Column;
  tickets: BoardTicket[];
  isPending: boolean;
}) => (
  <div className="bg-muted/50 flex min-h-0 min-w-56 flex-1 shrink-0 basis-0 flex-col rounded-lg">
    <div className="flex items-center gap-2 px-3 py-2.5">
      <span className={cn("size-2 rounded-full", column.dot)} />
      <span className="text-sm font-medium">{column.label}</span>
      {isPending ? (
        <Skeleton appearance="rounded" className="ml-auto h-3 w-4" />
      ) : (
        <span className="text-muted-foreground ml-auto text-xs tabular-nums">
          {tickets.length}
        </span>
      )}
    </div>
    <div className="scroll-fade-b flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
      {isPending ? (
        <Skeleton appearance="rounded" className="flex-1" />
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

const Board = ({ tickets }: { tickets: BoardTicket[] | null }) => {
  const isPending = tickets === null;

  const ticketsByColumn = useMemo(
    () =>
      new Map(
        COLUMNS.map((column) => [
          column.key,
          (tickets ?? [])
            .filter((ticket) => column.statuses.includes(ticket.status))
            .toSorted(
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
};

export const TriageBoard = ({
  preloadedTickets,
}: {
  preloadedTickets: Preloaded<typeof api.tickets.board>;
}) => {
  const tickets = usePreloadedAuthQuery(preloadedTickets);

  return <Board tickets={tickets} />;
};

export const TriageBoardSkeleton = () => <Board tickets={null} />;
