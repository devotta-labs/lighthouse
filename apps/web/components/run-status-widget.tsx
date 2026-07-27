"use client"

import { useEffect, useState } from "react"
import { convexQuery } from "@convex-dev/react-query"
import { useQuery } from "@tanstack/react-query"
import {
  ClockIcon,
  FileIcon,
  PlayIcon,
  PulseIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Doc } from "@workspace/backend/convex/_generated/dataModel"
import { cn } from "@workspace/ui/lib/utils"

import { RUN_STATUS_LABELS, RUN_STATUS_STYLES } from "@/lib/triage/status"

const VERDICT_LABELS: Record<string, string> = {
  reproduced: "Reproduced",
  notReproducible: "Not reproducible",
  notReproduced: "Not reproduced",
  needsHuman: "Needs human",
  blocked: "Blocked",
}

const VERDICT_STYLES: Record<string, string> = {
  reproduced: "bg-red-500/10 text-red-600",
  notReproducible: "bg-emerald-500/10 text-emerald-600",
  notReproduced: "bg-emerald-500/10 text-emerald-600",
  needsHuman: "bg-amber-500/10 text-amber-600",
  blocked: "bg-amber-500/10 text-amber-600",
}

const formatDuration = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`
  if (minutes > 0) return `${minutes}m ${String(seconds).padStart(2, "0")}s`
  return `${seconds}s`
}

const formatTime = (value: number) =>
  new Date(value).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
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

export function RunStatusWidget({
  run,
  lastActivityAt,
}: {
  run: Doc<"triageRuns">
  lastActivityAt: number | null
}) {
  const isLive = run.status === "queued" || run.status === "running"
  const now = useTicker(isLive)
  const elapsed =
    run.startedAt === undefined ? null : (run.finishedAt ?? now) - run.startedAt

  return (
    <div className="w-72 rounded-xl border bg-background/90 shadow-sm backdrop-blur">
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
        <WidgetRow
          icon={<ClockIcon />}
          label={run.finishedAt === undefined ? "Elapsed" : "Duration"}
        >
          {elapsed === null ? "—" : formatDuration(elapsed)}
        </WidgetRow>
        <WidgetRow icon={<PlayIcon />} label="Started">
          {run.startedAt === undefined ? "—" : formatTime(run.startedAt)}
        </WidgetRow>
        <WidgetRow icon={<PulseIcon />} label="Last activity">
          {lastActivityAt === null ? "—" : formatTime(lastActivityAt)}
        </WidgetRow>
      </div>

      {run.error !== undefined && (
        <div className="flex items-start gap-2 border-t px-3 py-2.5 text-xs text-red-600">
          <WarningCircleIcon className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0 break-words">{run.error}</span>
        </div>
      )}

      {run.result && (
        <div className="space-y-2 border-t px-3 py-2.5">
          <div className="flex items-center text-xs text-muted-foreground">
            Result
            <span
              className={cn(
                "ml-auto rounded-full px-2 py-0.5 font-medium",
                VERDICT_STYLES[run.result.overallVerdict]
              )}
            >
              {VERDICT_LABELS[run.result.overallVerdict]}
            </span>
          </div>
          <p className="line-clamp-4 text-xs leading-relaxed text-muted-foreground">
            {run.result.summary}
          </p>
          <div className="space-y-1">
            {run.result.checks.map((check) => (
              <div
                key={check.dhis2Version}
                className="flex items-center gap-2 text-xs"
              >
                <span className="font-mono">{check.dhis2Version}</span>
                <span
                  className={cn(
                    "ml-auto rounded-full px-2 py-0.5 font-medium",
                    VERDICT_STYLES[check.verdict]
                  )}
                >
                  {VERDICT_LABELS[check.verdict]}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <ArtifactSection run={run} />
    </div>
  )
}
