"use client";

import { convexQuery } from "@convex-dev/react-query";
import { CaretRightIcon } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { Response } from "@workspace/ui/components/response";
import { cn } from "@workspace/ui/lib/utils";
import { useConvexAuth } from "convex/react";
import { useState } from "react";

import { ArtifactGallery } from "@/components/artifact-gallery";
import { CollapsibleReportCard } from "@/components/collapsible-report-card";
import { VerdictDot } from "@/components/dashboard-atoms";
import type { RunResult } from "@/lib/triage/status";
import { CHECK_VERDICT_LABELS, VERDICT_TEXT_STYLES } from "@/lib/triage/status";

type Check = RunResult["checks"][number];

const CheckRow = ({ check }: { check: Check }) => {
  const [open, setOpen] = useState(false);
  const hasDetails = check.details.trim().length > 0 || check.apps.length > 0;

  return (
    <div className="border-t">
      <button
        className={cn(
          "flex w-full items-center gap-2.5 px-4 py-2.5 text-left",
          hasDetails && "hover:bg-muted/40 transition-colors"
        )}
        disabled={!hasDetails}
        onClick={() => hasDetails && setOpen((value) => !value)}
        type="button"
      >
        <CaretRightIcon
          className={cn(
            "text-muted-foreground/60 size-3 shrink-0 transition-transform",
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
        <div className="space-y-2 px-4 pb-3 pl-9.5">
          {check.details.trim().length > 0 && (
            <Response
              appearance="detail"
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
                  className="bg-muted/60 text-muted-foreground rounded-md px-1.5 py-0.5 font-mono text-xs"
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
};

const ArtifactStrip = ({ runId }: { runId: Id<"triageRuns"> }) => {
  const { isAuthenticated } = useConvexAuth();

  const { data: artifacts } = useQuery(
    convexQuery(api.runs.artifactsForRun, isAuthenticated ? { runId } : "skip")
  );

  if (!artifacts || artifacts.length === 0) {
    return null;
  }

  return (
    <div className="border-t px-4 py-3">
      <div className="text-muted-foreground text-xs">Artifacts</div>
      <ArtifactGallery artifacts={artifacts} className="mt-2" />
    </div>
  );
};

export const RunResultCard = ({
  runId,
  result,
}: {
  runId: Id<"triageRuns">;
  result: RunResult;
}) => (
  <CollapsibleReportCard title="Triage result">
    <div className="px-4 pb-3">
      <Response appearance="report" disallowedElements={["img"]} mode="static">
        {result.summary}
      </Response>
    </div>
    {result.checks.map((check) => (
      <CheckRow check={check} key={check.dhis2Version} />
    ))}
    <ArtifactStrip runId={runId} />
  </CollapsibleReportCard>
);
