"use client";

import { convexQuery } from "@convex-dev/react-query";
import { CaretRightIcon, FileIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { Response } from "@workspace/ui/components/response";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";

import {
  ArtifactLightbox,
  ArtifactMediaTile,
  isMediaArtifact,
} from "@/components/artifact-lightbox";
import { CollapsibleReportCard } from "@/components/collapsible-report-card";
import {
  CHECK_VERDICT_LABELS,
  type CheckVerdict,
  type OverallVerdict,
  type RunResult,
  VERDICT_DOT_STYLES,
  VERDICT_TEXT_STYLES,
} from "@/lib/triage/status";

type Check = RunResult["checks"][number];

const RESULT_MARKDOWN_STYLES =
  "text-foreground/80 [&_:is(h1,h2,h3,h4,h5,h6,strong)]:text-foreground [&_code]:text-foreground/90";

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
              className={cn(RESULT_MARKDOWN_STYLES, "text-xs")}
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
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (!artifacts || artifacts.length === 0) {
    return null;
  }

  const media = artifacts.filter(isMediaArtifact);

  return (
    <div className="border-t px-4 py-3">
      <div className="text-muted-foreground text-xs">Artifacts</div>
      <ScrollArea className="mt-2" orientation="horizontal">
        <div className="flex w-max gap-2 pb-2.5">
          {artifacts.map((artifact) => {
            if (artifact.url === null) {
              return null;
            }
            const mediaIndex = media.findIndex(
              (entry) => entry._id === artifact._id
            );
            const mediaArtifact = mediaIndex >= 0 ? media[mediaIndex] : null;
            return mediaArtifact ? (
              <ArtifactMediaTile
                artifact={mediaArtifact}
                key={artifact._id}
                onOpen={() => setOpenIndex(mediaIndex)}
              />
            ) : (
              <a
                className="flex size-24 shrink-0 flex-col items-center justify-center gap-2 rounded-md border px-2 transition-colors hover:bg-muted/40"
                download={artifact.fileName}
                href={artifact.url}
                key={artifact._id}
                rel="noopener noreferrer"
                target="_blank"
                title={artifact.displayName}
              >
                <FileIcon className="size-6 shrink-0 text-muted-foreground" />
                <span className="w-full truncate text-center text-[10px] text-muted-foreground">
                  {artifact.displayName}
                </span>
              </a>
            );
          })}
        </div>
      </ScrollArea>
      <ArtifactLightbox
        index={openIndex}
        media={media}
        onClose={() => setOpenIndex(null)}
        onIndexChange={setOpenIndex}
      />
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
    <CollapsibleReportCard title="Triage result">
      <div className="px-4 pb-3">
        <Response
          className={RESULT_MARKDOWN_STYLES}
          disallowedElements={["img"]}
          mode="static"
        >
          {result.summary}
        </Response>
      </div>
      {result.checks.map((check) => (
        <CheckRow check={check} key={check.dhis2Version} />
      ))}
      <ArtifactStrip runId={runId} />
    </CollapsibleReportCard>
  );
}
