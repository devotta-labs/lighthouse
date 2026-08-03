"use client"

import { useEffect, useState } from "react"
import { convexAction, convexQuery } from "@convex-dev/react-query"
import { useQuery } from "@tanstack/react-query"
import {
  ClockIcon,
  FileIcon,
  PlayIcon,
  PulseIcon,
  ToolboxIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Doc } from "@workspace/backend/convex/_generated/dataModel"
import { cn } from "@workspace/ui/lib/utils"

import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon"
import { formatDuration } from "@/lib/format-duration"
import { RUN_STATUS_LABELS, RUN_STATUS_STYLES } from "@/lib/triage/status"

const formatDateTime = (value: number) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  })

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

function useTicker(active: boolean) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [active])
  return now
}

function WidgetRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-muted-foreground [&_svg]:size-3.5">{icon}</span>
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto font-medium tabular-nums">{children}</span>
    </div>
  )
}

function ArtifactSection({ run }: { run: Doc<"triageRuns"> }) {
  const { data: artifacts } = useQuery(
    convexQuery(api.runs.artifactsForRun, { runId: run._id })
  )

  if (!artifacts || artifacts.length === 0) return null

  return (
    <div className="space-y-2 border-t px-3 py-2.5">
      <div className="flex items-center text-xs text-muted-foreground">
        Artifacts
        <span className="ml-auto tabular-nums">{artifacts.length}</span>
      </div>
      <div className="max-h-56 space-y-2 overflow-y-auto">
        {artifacts.map((artifact) =>
          artifact.url === null ? null : artifact.fileType.startsWith(
              "image/"
            ) ? (
            <a
              key={artifact._id}
              href={artifact.url}
              target="_blank"
              rel="noreferrer"
              className="block"
            >
              <img
                src={artifact.url}
                alt={artifact.displayName}
                className="h-24 w-full rounded-md border bg-card object-cover"
              />
              <div className="mt-1 truncate text-xs text-muted-foreground">
                {artifact.displayName}
              </div>
            </a>
          ) : (
            <a
              key={artifact._id}
              href={artifact.url}
              target="_blank"
              rel="noreferrer"
              download={artifact.fileName}
              className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-xs hover:border-muted-foreground/30"
            >
              <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate">{artifact.displayName}</span>
            </a>
          )
        )}
      </div>
    </div>
  )
}

function TicketRow({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 text-xs">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="ml-auto min-w-0 text-right font-medium">{children}</span>
    </div>
  )
}

function TicketSection({ jiraKey }: { jiraKey: string }) {
  const { data: details } = useQuery({
    ...convexAction(api.jira.issueMetadata, { jiraKey }),
    staleTime: 5 * 60 * 1000,
  })

  return (
    <div className="space-y-2 border-t px-3 py-2.5">
      <div className="text-xs font-medium text-muted-foreground">Ticket</div>
      <div className="space-y-1.5">
        <TicketRow label="Reporter">{details?.reporter ?? "—"}</TicketRow>
        <TicketRow label="Created">
          {details?.createdAt ? formatDate(details.createdAt) : "—"}
        </TicketRow>
        <TicketRow label="Issue type">{details?.issueType ?? "—"}</TicketRow>
        <TicketRow label="Jira status">{details?.status ?? "—"}</TicketRow>
        <TicketRow label="Affected versions">
          {details?.affectedVersions.join(", ") || "—"}
        </TicketRow>
      </div>
    </div>
  )
}

export function RunStatusWidget({
  run,
  jiraKey,
  lastActivityAt,
  className,
}: {
  run: Doc<"triageRuns">
  jiraKey: string | null
  lastActivityAt: number | null
  className?: string
}) {
  const isLive =
    run.status === "queued" ||
    run.status === "running" ||
    run.status === "cancelling"
  const now = useTicker(isLive)
  const elapsed =
    run.startedAt === undefined ? null : (run.finishedAt ?? now) - run.startedAt

  return (
    <div
      data-slot="run-status-widget"
      className={cn(
        "w-72 rounded-xl border bg-background/90 shadow-sm backdrop-blur",
        className
      )}
    >
      <div className="flex items-center justify-between px-3 py-2.5">
        <span className="text-xs font-medium text-muted-foreground">Run</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-xs font-medium",
            RUN_STATUS_STYLES[run.status]
          )}
        >
          {RUN_STATUS_LABELS[run.status]}
        </span>
      </div>

      <div className="space-y-1.5 border-t px-3 py-2.5">
        {run.harness && (
          <WidgetRow icon={<ToolboxIcon />} label="Harness">
            <span className="inline-flex items-center gap-1.5">
              <HarnessIcon className="size-3.5" provider={run.harness} />
              {HARNESS_LABELS[run.harness]}
            </span>
          </WidgetRow>
        )}
        <WidgetRow
          icon={<ClockIcon />}
          label={run.finishedAt === undefined ? "Elapsed" : "Duration"}
        >
          {elapsed === null ? "—" : formatDuration(elapsed)}
        </WidgetRow>
        <WidgetRow icon={<PlayIcon />} label="Started at">
          {run.startedAt === undefined ? "—" : formatDateTime(run.startedAt)}
        </WidgetRow>
        <WidgetRow icon={<PulseIcon />} label="Last activity at">
          {lastActivityAt === null ? "—" : formatDateTime(lastActivityAt)}
        </WidgetRow>
      </div>

      {jiraKey !== null && <TicketSection jiraKey={jiraKey} />}

      {run.error !== undefined && (
        <div className="flex items-start gap-2 border-t px-3 py-2.5 text-xs text-red-600">
          <WarningCircleIcon className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0 break-words">{run.error}</span>
        </div>
      )}

      {run.result === undefined && <ArtifactSection run={run} />}
    </div>
  )
}
