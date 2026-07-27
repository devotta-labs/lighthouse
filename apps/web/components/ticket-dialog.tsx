"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import {
  ArrowSquareOutIcon,
  BroadcastIcon,
  PlayIcon,
} from "@phosphor-icons/react"
import type { Doc } from "@workspace/backend/convex/_generated/dataModel"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import { cn } from "@workspace/ui/lib/utils"

import { startTriage } from "@/app/triage/actions"
import { TICKET_STATUS_LABELS } from "@/lib/triage/status"

const formatDate = (value: number) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm">{value}</span>
    </div>
  )
}

function OpenTicketBody({
  ticket,
  onStarted,
}: {
  ticket: Doc<"tickets">
  onStarted: () => void
}) {
  const [isStarting, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const handleStart = () => {
    setError(null)
    startTransition(async () => {
      const result = await startTriage(ticket.jiraKey)
      if (result.ok) {
        onStarted()
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <div className="mt-5 rounded-lg border bg-muted/30 p-4">
      <div className="text-sm font-medium">Triage</div>
      <p className="mt-1 text-sm text-muted-foreground">
        Not triaged yet. Starting a run boots a sandboxed agent that tries to
        reproduce the bug on the dev build and the three latest supported
        versions, then reports a per-version verdict here.
      </p>
      <Button className="mt-3" disabled={isStarting} onClick={handleStart}>
        <PlayIcon />
        {isStarting ? "Starting…" : "Start triage"}
      </Button>
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
  )
}

export function TicketDialog({
  ticket,
  onOpenChange,
}: {
  ticket: Doc<"tickets"> | null
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={ticket !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {ticket && (
          <div className="flex min-w-0 flex-col">
            <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
              {ticket.jiraKey}
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 font-sans text-xs font-medium",
                  ticket.status === "open"
                    ? "bg-muted text-muted-foreground"
                    : "bg-blue-500/10 text-blue-600"
                )}
              >
                {TICKET_STATUS_LABELS[ticket.status]}
              </span>
            </div>
            <DialogTitle className="mt-2 text-base leading-snug font-semibold">
              {ticket.summary}
            </DialogTitle>

            {ticket.status === "open" ? (
              <OpenTicketBody
                ticket={ticket}
                onStarted={() => onOpenChange(false)}
              />
            ) : ticket.status === "triaging" && ticket.latestRunId ? (
              <div className="mt-5 rounded-lg border bg-muted/30 p-4">
                <div className="text-sm font-medium">Triage in progress</div>
                <p className="mt-1 text-sm text-muted-foreground">
                  A sandboxed agent is reproducing this bug. Follow the
                  transcript, vitals and artifacts as they arrive.
                </p>
                <Button
                  className="mt-3"
                  render={<Link href={`/triage/runs/${ticket.latestRunId}`} />}
                  nativeButton={false}
                >
                  <BroadcastIcon />
                  View live run
                </Button>
              </div>
            ) : (
              <p className="mt-5 text-sm text-muted-foreground">
                No detail view for this status yet.
              </p>
            )}

            <div className="mt-5 space-y-1.5 border-t pt-4">
              {ticket.issueType && (
                <MetaRow label="Issue type" value={ticket.issueType} />
              )}
              <MetaRow
                label="Imported"
                value={formatDate(ticket._creationTime)}
              />
            </div>

            <a
              href={ticket.jiraUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowSquareOutIcon className="size-3.5" />
              Open in Jira
            </a>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
