"use client";

import { convexAction, convexQuery } from "@convex-dev/react-query";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Doc, Id } from "@workspace/backend/convex/_generated/dataModel";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";

import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import { TicketDialog } from "@/components/ticket-dialog";

type TicketStatus = Doc<"tickets">["status"];
type BoardTicket = Doc<"tickets"> & {
  harness: ExecutionHarnessProvider | null;
};

interface Column {
  dot: string;
  label: string;
  status: TicketStatus;
}

const LANES: Array<{ key: string; columns: Column[] }> = [
  {
    columns: [{ dot: "bg-muted-foreground/40", label: "Open", status: "open" }],
    key: "open",
  },
  {
    columns: [{ dot: "bg-violet-500", label: "Queued", status: "queued" }],
    key: "queued",
  },
  {
    columns: [{ dot: "bg-blue-500", label: "Triaging", status: "triaging" }],
    key: "triaging",
  },
  {
    columns: [
      { dot: "bg-amber-500", label: "Needs human", status: "needsHuman" },
      {
        dot: "bg-muted-foreground/40",
        label: "Not reproducible",
        status: "notReproducible",
      },
      { dot: "bg-red-500", label: "Failed", status: "failed" },
    ],
    key: "followUp",
  },
  {
    columns: [
      { dot: "bg-emerald-500", label: "Success", status: "reproduced" },
      { dot: "bg-muted-foreground/40", label: "Closed", status: "closed" },
    ],
    key: "done",
  },
];

function TicketCard({
  ticket,
  onSelect,
}: {
  ticket: BoardTicket;
  onSelect: (ticketId: Id<"tickets">) => void;
}) {
  const queryClient = useQueryClient();

  const prefetchDetails = () => {
    void queryClient.prefetchQuery({
      ...convexAction(api.jira.issueDetails, { jiraKey: ticket.jiraKey }),
      staleTime: 30_000,
    });
  };

  return (
    <button
      className="block w-full rounded-md border bg-card p-3 text-left transition-colors hover:border-muted-foreground/30"
      onClick={() => onSelect(ticket._id)}
      onFocus={prefetchDetails}
      onPointerEnter={prefetchDetails}
      type="button"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="font-mono text-muted-foreground text-xs">
          {ticket.jiraKey}
        </div>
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
      </div>
      <div className="mt-1 line-clamp-3 min-w-0 break-words font-medium text-sm leading-snug">
        {ticket.summary}
      </div>
    </button>
  );
}

function BoardColumn({
  column,
  tickets,
  isPending,
  onSelect,
}: {
  column: Column;
  tickets: BoardTicket[];
  isPending: boolean;
  onSelect: (ticketId: Id<"tickets">) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-lg bg-muted/50">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className={cn("size-2 rounded-full", column.dot)} />
        <span className="font-medium text-sm">{column.label}</span>
        <span className="ml-auto text-muted-foreground text-xs tabular-nums">
          {tickets.length}
        </span>
      </div>
      <div className="scroll-fade-b flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {isPending ? (
          <Skeleton className="h-16 rounded-md" />
        ) : (
          tickets.map((ticket) => (
            <TicketCard key={ticket._id} onSelect={onSelect} ticket={ticket} />
          ))
        )}
      </div>
    </div>
  );
}

export function TriageBoard({
  isCodexConfigured,
}: {
  isCodexConfigured: boolean;
}) {
  const { data: tickets, isPending } = useQuery(
    convexQuery(api.tickets.board, {})
  );
  const [selectedTicketId, setSelectedTicketId] =
    useState<Id<"tickets"> | null>(null);
  const selectedTicket =
    tickets?.find((ticket) => ticket._id === selectedTicketId) ?? null;

  const byStatus = (status: TicketStatus) =>
    tickets?.filter((ticket) => ticket.status === status) ?? [];

  return (
    <div className="flex h-full flex-col gap-3">
      <p className="text-muted-foreground text-sm">
        {isPending ? "Loading tickets…" : `${tickets?.length ?? 0} tickets`}
      </p>
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-2">
        {LANES.map((lane) => (
          <div
            className="flex min-w-56 flex-1 shrink-0 basis-0 flex-col gap-3"
            key={lane.key}
          >
            {lane.columns.map((column) => (
              <BoardColumn
                column={column}
                isPending={isPending}
                key={column.status}
                onSelect={setSelectedTicketId}
                tickets={byStatus(column.status)}
              />
            ))}
          </div>
        ))}
      </div>
      <TicketDialog
        isCodexConfigured={isCodexConfigured}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedTicketId(null);
          }
        }}
        ticket={selectedTicket}
      />
    </div>
  );
}
