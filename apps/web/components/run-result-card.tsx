"use client";

import { convexQuery } from "@convex-dev/react-query";
import { CaretRightIcon, FileIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { Response } from "@workspace/ui/components/response";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";

import {
  CHECK_VERDICT_LABELS,
  type CheckVerdict,
  OVERALL_VERDICT_LABELS,
  type OverallVerdict,
  type RunResult,
  VERDICT_DOT_STYLES,
  VERDICT_TEXT_STYLES,
} from "@/lib/triage/status";

type Check = RunResult["checks"][number];

function VerdictDot({
  verdict,
  className,
}: {
  verdict: OverallVerdict | CheckVerdict;
  className?: string;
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
  );
}

function CheckRow({ check }: { check: Check }) {
  const [open, setOpen] = useState(false);
  const hasDetails = check.details.trim().length > 0 || check.apps.length > 0;
  return (
    <div className="border-t">
      <button
        className={cn(
          "flex w-full items-center gap-2.5 px-4 py-2.5 text-left",
          hasDetails && "transition-colors hover:bg-muted/40"
        )}
        disabled={!hasDetails}
        onClick={() => hasDetails && setOpen((value) => !value)}
        type="button"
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
            "ml-auto flex shrink-0 items-center gap-1.5 font-medium text-xs",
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
            <Response
              className="text-muted-foreground text-xs"
              disallowedElements={["img"]}
              mode="static"
            >
              {check.details}
            </Response>
          )}
          {check.apps.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {check.apps.map((app) => (
                <span
                  className="rounded-md bg-muted/60 px-1.5 py-0.5 font-mono text-muted-foreground text-xs"
                  key={`${app.id}@${app.version}`}
                >
                  {app.id}@{app.version}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ArtifactStrip({ runId }: { runId: Id<"triageRuns"> }) {
  const { data: artifacts } = useQuery(
    convexQuery(api.runs.artifactsForRun, { runId })
  );

  if (!artifacts || artifacts.length === 0) {
    return null;
  }

  return (
    <div className="border-t px-4 py-3">
      <div className="text-muted-foreground text-xs">Artifacts</div>
      <div className="mt-2 flex flex-wrap gap-2">
        {artifacts.map((artifact) =>
          artifact.url === null ? null : artifact.fileType.startsWith(
              "image/"
            ) ? (
            <a
              className="group w-40"
              href={artifact.url}
              key={artifact._id}
              rel="noopener noreferrer"
              target="_blank"
            >
              <img
                alt={artifact.displayName}
                className="h-24 w-full rounded-md border bg-muted object-cover transition-opacity group-hover:opacity-90"
                src={artifact.url}
              />
              <div className="mt-1 truncate text-muted-foreground text-xs">
                {artifact.displayName}
              </div>
            </a>
          ) : (
            <a
              className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors hover:bg-muted/40"
              download={artifact.fileName}
              href={artifact.url}
              key={artifact._id}
              rel="noopener noreferrer"
              target="_blank"
            >
              <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="max-w-48 truncate">{artifact.displayName}</span>
            </a>
          )
        )}
      </div>
    </div>
  );
}

export function RunResultCard({
  runId,
  result,
}: {
  runId: Id<"triageRuns">;
  result: RunResult;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
      <header className="px-4 pt-3.5 pb-3">
        <div className="text-muted-foreground text-xs">Triage result</div>
        <h2
          className={cn(
            "mt-1.5 flex items-center gap-2 font-semibold text-sm",
            VERDICT_TEXT_STYLES[result.overallVerdict]
          )}
        >
          <VerdictDot verdict={result.overallVerdict} />
          {OVERALL_VERDICT_LABELS[result.overallVerdict]}
        </h2>
        <Response
          className="mt-1.5 text-muted-foreground"
          disallowedElements={["img"]}
          mode="static"
        >
          {result.summary}
        </Response>
      </header>
      {result.checks.map((check) => (
        <CheckRow check={check} key={check.dhis2Version} />
      ))}
      <ArtifactStrip runId={runId} />
    </section>
  );
}
