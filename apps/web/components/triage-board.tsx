"use client"

import { convexQuery } from "@convex-dev/react-query"
import { useQuery } from "@tanstack/react-query"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Doc } from "@workspace/backend/convex/_generated/dataModel"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"

type TicketStatus = Doc<"tickets">["status"]

type Column = {
  status: TicketStatus
  label: string
  dot: string
}

const LANES: Array<{ key: string; columns: Column[] }> = [
  {
    key: "open",
    columns: [{ status: "open", label: "Open", dot: "bg-muted-foreground/40" }],
  },
  {
    key: "triaging",
    columns: [{ status: "triaging", label: "Triaging", dot: "bg-blue-500" }],
  },
  {
    key: "followUp",
    columns: [
      { status: "needsHuman", label: "Needs human", dot: "bg-amber-500" },
      {
        status: "notReproducible",
        label: "Not reproducible",
        dot: "bg-muted-foreground/40",
      },
      { status: "failed", label: "Failed", dot: "bg-red-500" },
    ],
  },
  {
    key: "done",
    columns: [
      { status: "reproduced", label: "Success", dot: "bg-emerald-500" },
      { status: "closed", label: "Closed", dot: "bg-muted-foreground/40" },
    ],
  },
]

function TicketCard({ ticket }: { ticket: Doc<"tickets"> }) {
  return (
    <a
      href={ticket.jiraUrl}
      target="_blank"
      rel="noreferrer"
      className="block rounded-md border bg-card p-3 transition-colors hover:border-muted-foreground/30"
    >
      <div className="font-mono text-xs text-muted-foreground">
        {ticket.jiraKey}
      </div>
      <div className="mt-1 text-sm leading-snug font-medium">
        {ticket.summary}
      </div>
    </a>
  )
}

function BoardColumn({
  column,
  tickets,
  isPending,
}: {
  column: Column
  tickets: Array<Doc<"tickets">>
  isPending: boolean
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col rounded-lg bg-muted/50">
      <div className="flex items-center gap-2 px-3 py-2.5">
        <span className={cn("size-2 rounded-full", column.dot)} />
        <span className="text-sm font-medium">{column.label}</span>
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
          {tickets.length}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {isPending ? (
          <Skeleton className="h-16 rounded-md" />
        ) : (
          tickets.map((ticket) => (
            <TicketCard key={ticket._id} ticket={ticket} />
          ))
        )}
      </div>
    </div>
  )
}

export function TriageBoard() {
  const { data: tickets, isPending } = useQuery(
    convexQuery(api.tickets.board, {})
  )

  const byStatus = (status: TicketStatus) =>
    tickets?.filter((ticket) => ticket.status === status) ?? []

  return (
    <div className="flex h-full flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        {isPending ? "Loading tickets…" : `${tickets?.length ?? 0} tickets`}
      </p>
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-2">
        {LANES.map((lane) => (
          <div
            key={lane.key}
            className="flex min-w-56 flex-1 shrink-0 basis-0 flex-col gap-3"
          >
            {lane.columns.map((column) => (
              <BoardColumn
                key={column.status}
                column={column}
                tickets={byStatus(column.status)}
                isPending={isPending}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
