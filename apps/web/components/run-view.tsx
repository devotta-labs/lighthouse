"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import { convexQuery } from "@convex-dev/react-query"
import { useQuery } from "@tanstack/react-query"
import {
  ArrowLeftIcon,
  ArrowSquareOutIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"

import { RunResultCard } from "@/components/run-result-card"
import { RunStatusWidget } from "@/components/run-status-widget"
import { RunTranscript } from "@/components/run-transcript"
import {
  RUN_STATUS_LABELS,
  RUN_STATUS_STYLES,
  TICKET_STATUS_LABELS,
} from "@/lib/triage/status"

export function RunView({ runId }: { runId: string }) {
  const [lastActivityAt, setLastActivityAt] = useState<number | null>(null)
  const onActivity = useCallback((at: number) => setLastActivityAt(at), [])

  const { data, isPending, isError } = useQuery(
    convexQuery(api.runs.watch, { runId: runId as Id<"triageRuns"> })
  )

  const run = data?.run

  if (isPending) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24" />
      </div>
    )
  }

  if (isError || !data || !run) {
    return (
      <div className="flex h-full flex-col items-start gap-3 p-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <WarningCircleIcon className="size-4" />
          This run does not exist.
        </div>
        <Button
          variant="outline"
          render={<Link href="/triage" />}
          nativeButton={false}
        >
          <ArrowLeftIcon />
          Back to board
        </Button>
      </div>
    )
  }

  const ticket = data.ticket
  const summary = ticket?.summary ?? run.ticketSnapshot.summary

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b px-6 py-3">
        <Link
          href="/triage"
          className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeftIcon className="size-3.5" />
          Board
        </Link>
        <div className="flex min-w-0 items-center gap-2">
          <span className="shrink-0 font-mono text-xs text-muted-foreground">
            {ticket?.jiraKey ?? "Unknown ticket"}
          </span>
          <h1 className="truncate text-sm font-medium">{summary}</h1>
          {ticket && (
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {TICKET_STATUS_LABELS[ticket.status]}
            </span>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-3">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-xs font-medium lg:hidden",
              RUN_STATUS_STYLES[run.status]
            )}
          >
            {RUN_STATUS_LABELS[run.status]}
          </span>
          {ticket && (
            <a
              href={ticket.jiraUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <ArrowSquareOutIcon className="size-3.5" />
              Jira
            </a>
          )}
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        {run.workflowRunId ? (
          <RunTranscript
            key={run.workflowRunId}
            workflowRunId={run.workflowRunId}
            runStatus={run.status}
            runError={run.error}
            startedAt={run.startedAt}
            workedForMs={
              run.startedAt !== undefined && run.finishedAt !== undefined
                ? run.finishedAt - run.startedAt
                : null
            }
            onActivity={onActivity}
            footer={
              run.result ? (
                <RunResultCard runId={run._id} result={run.result} />
              ) : undefined
            }
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-sm text-muted-foreground">
              Waiting for the workflow to attach to this run…
            </p>
          </div>
        )}
        <div className="absolute top-4 right-4 z-10 hidden lg:block">
          <RunStatusWidget run={run} lastActivityAt={lastActivityAt} />
        </div>
      </div>
    </div>
  )
}
