"use client"

import { useState } from "react"
import { convexAction, convexQuery } from "@convex-dev/react-query"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Doc, Id } from "@workspace/backend/convex/_generated/dataModel"
import type { ExecutionHarnessProvider } from "@workspace/triage-agent"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"

import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon"
import { TicketDialog } from "@/components/ticket-dialog"

type TicketStatus = Doc<"tickets">["status"]
type BoardTicket = Doc<"tickets"> & {
  harness: ExecutionHarnessProvider | null
}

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
    key: "queued",
    columns: [{ status: "queued", label: "Queued", dot: "bg-violet-500" }],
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

function TicketCard({
  ticket,
  onSelect,
}: {
  ticket: BoardTicket
  onSelect: (ticketId: Id<"tickets">) => void
}) {
  const queryClient = useQueryClient()

  const prefetchDetails = () => {
    void queryClient.prefetchQuery({
      ...convexAction(api.jira.issueDetails, { jiraKey: ticket.jiraKey }),
      staleTime: 30_000,
    })
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(ticket._id)}
      onPointerEnter={prefetchDetails}
      onFocus={prefetchDetails}
      className="block w-full rounded-md border bg-card p-3 text-left transition-colors hover:border-muted-foreground/30"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="font-mono text-xs text-muted-foreground">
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
      <div className="mt-1 line-clamp-3 min-w-0 text-sm leading-snug font-medium break-words">
        {ticket.summary}
      </div>
    </button>
  )
}

function BoardColumn({
  column,
  tickets,
  isPending,
  onSelect,
}: {
  column: Column
  tickets: BoardTicket[]
  isPending: boolean
  onSelect: (ticketId: Id<"tickets">) => void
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
      <div className="flex flex-1 scroll-fade-b flex-col gap-2 overflow-y-auto px-2 pb-2">
        {isPending ? (
          <Skeleton className="h-16 rounded-md" />
        ) : (
          tickets.map((ticket) => (
            <TicketCard key={ticket._id} ticket={ticket} onSelect={onSelect} />
          ))
        )}
      </div>
    </div>
  )
}

export function TriageBoard({
  isCodexConfigured,
}: {
  isCodexConfigured: boolean
}) {
  const { data: tickets, isPending } = useQuery(
    convexQuery(api.tickets.board, {})
  )
  const [selectedTicketId, setSelectedTicketId] =
    useState<Id<"tickets"> | null>(null)
  const selectedTicket =
    tickets?.find((ticket) => ticket._id === selectedTicketId) ?? null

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
                onSelect={setSelectedTicketId}
              />
            ))}
          </div>
        ))}
      </div>
      <TicketDialog
        isCodexConfigured={isCodexConfigured}
        ticket={selectedTicket}
        onOpenChange={(open) => {
          if (!open) setSelectedTicketId(null)
        }}
      />
    </div>
  )
}
