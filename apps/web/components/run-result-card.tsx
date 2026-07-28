"use client"

import { useState } from "react"
import { convexQuery } from "@convex-dev/react-query"
import { useQuery } from "@tanstack/react-query"
import { CaretRightIcon, FileIcon } from "@phosphor-icons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import { cn } from "@workspace/ui/lib/utils"

import {
  CHECK_VERDICT_LABELS,
  OVERALL_VERDICT_LABELS,
  VERDICT_DOT_STYLES,
  VERDICT_TEXT_STYLES,
  type CheckVerdict,
  type OverallVerdict,
  type RunResult,
} from "@/lib/triage/status"

type Check = RunResult["checks"][number]

function VerdictDot({
  verdict,
  className,
}: {
  verdict: OverallVerdict | CheckVerdict
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "size-2 shrink-0 rounded-full",
        VERDICT_DOT_STYLES[verdict],
        className
      )}
    />
  )
}

function CheckRow({ check }: { check: Check }) {
  const [open, setOpen] = useState(false)
  const hasDetails = check.details.trim().length > 0 || check.apps.length > 0
  return (
    <div className="border-t">
      <button
        type="button"
        onClick={() => hasDetails && setOpen((value) => !value)}
        disabled={!hasDetails}
        className={cn(
          "flex w-full items-center gap-2.5 px-4 py-2.5 text-left",
          hasDetails && "transition-colors hover:bg-muted/40"
        )}
      >
        <CaretRightIcon
          className={cn(
            "size-3 shrink-0 text-muted-foreground/60 transition-transform",
            open && "rotate-90",
            !hasDetails && "invisible"
          )}
        />
        <span className="font-mono text-xs">{check.dhis2Version}</span>
        <span
          className={cn(
            "ml-auto flex shrink-0 items-center gap-1.5 text-xs font-medium",
            VERDICT_TEXT_STYLES[check.verdict]
          )}
        >
          <VerdictDot verdict={check.verdict} />
          {CHECK_VERDICT_LABELS[check.verdict]}
        </span>
      </button>
      {open && (
        <div className="space-y-2 px-4 pb-3 pl-[38px]">
          {check.details.trim().length > 0 && (
            <p className="text-xs leading-relaxed break-words whitespace-pre-wrap text-muted-foreground">
              {check.details}
            </p>
          )}
          {check.apps.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {check.apps.map((app) => (
                <span
                  key={`${app.id}@${app.version}`}
                  className="rounded-md bg-muted/60 px-1.5 py-0.5 font-mono text-xs text-muted-foreground"
                >
                  {app.id}@{app.version}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ArtifactStrip({ runId }: { runId: Id<"triageRuns"> }) {
  const { data: artifacts } = useQuery(
    convexQuery(api.runs.artifactsForRun, { runId })
  )

  if (!artifacts || artifacts.length === 0) return null

  return (
    <div className="border-t px-4 py-3">
      <div className="text-xs text-muted-foreground">Artifacts</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {artifacts.map((artifact) =>
          artifact.url === null ? null : artifact.fileType.startsWith(
              "image/"
            ) ? (
            <a
              key={artifact._id}
              href={artifact.url}
              target="_blank"
              rel="noreferrer"
              className="group w-40"
            >
              <img
                src={artifact.url}
                alt={artifact.displayName}
                className="h-24 w-full rounded-md border bg-muted object-cover transition-opacity group-hover:opacity-90"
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
              className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors hover:bg-muted/40"
            >
              <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="max-w-48 truncate">{artifact.displayName}</span>
            </a>
          )
        )}
      </div>
    </div>
  )
}

export function RunResultCard({
  runId,
  result,
}: {
  runId: Id<"triageRuns">
  result: RunResult
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <header className="px-4 pt-3.5 pb-3">
        <div className="text-xs text-muted-foreground">Triage result</div>
        <h2
          className={cn(
            "mt-1.5 flex items-center gap-2 text-sm font-semibold",
            VERDICT_TEXT_STYLES[result.overallVerdict]
          )}
        >
          <VerdictDot verdict={result.overallVerdict} />
          {OVERALL_VERDICT_LABELS[result.overallVerdict]}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed break-words text-muted-foreground">
          {result.summary}
        </p>
      </header>
      {result.checks.map((check) => (
        <CheckRow key={check.dhis2Version} check={check} />
      ))}
      <ArtifactStrip runId={runId} />
    </section>
  )
}
