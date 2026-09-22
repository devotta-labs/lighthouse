"use client";

import { ArrowLeftIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { useSuspenseQuery } from "@tanstack/react-query";
import Link from "next/link";

import { RunTranscript } from "@/components/run-transcript";
import { runWatchRefetchInterval } from "@/lib/triage/status";
import { useTRPC } from "@/lib/trpc/client";

const STAGE_LABELS = {
  triage: "Reproduction transcript",
  verifier: "Quality-check transcript",
} as const;

export const StageTranscriptView = ({
  jiraKey,
  runId,
  stage,
}: {
  jiraKey: string;
  runId: string;
  stage: "verifier" | "triage";
}) => {
  const trpc = useTRPC();

  const { data } = useSuspenseQuery(
    trpc.runs.watch.queryOptions(
      { runId },
      { refetchInterval: runWatchRefetchInterval }
    )
  );

  const run = data?.run;
  const runHref = `/triage/${jiraKey}/runs/${runId}`;

  if (!(data && run)) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <WarningCircleIcon className="text-muted-foreground size-8" />
        <p className="text-muted-foreground text-sm">
          This run does not exist.
        </p>
      </div>
    );
  }

  const state = run.stages[stage];

  const transcriptStatus = (() => {
    if (state.status === "pending") {
      return "queued" as const;
    }

    if (state.status === "skipped") {
      return "succeeded" as const;
    }

    return state.status;
  })();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b px-6 py-3">
        <Link
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs"
          href={runHref}
        >
          <ArrowLeftIcon className="size-3.5" />
          Run dashboard
        </Link>
        <span className="text-muted-foreground font-mono text-xs">
          {jiraKey}
        </span>
        <h1 className="text-sm font-medium">{STAGE_LABELS[stage]}</h1>
      </header>
      <div className="min-h-0 flex-1">
        {state.status === "skipped" && (
          <div className="flex h-full items-center justify-center">
            <p className="text-muted-foreground text-sm">
              This stage was skipped, so it has no transcript.
            </p>
          </div>
        )}
        {!(state.status === "skipped") && run.workflowRunId && (
          <RunTranscript
            key={`${run.workflowRunId}:${stage}`}
            runError={state.error}
            runStatus={transcriptStatus}
            stage={stage}
            startedAt={state.startedAt}
            workedForMs={
              state.startedAt !== undefined && state.finishedAt !== undefined
                ? state.finishedAt - state.startedAt
                : null
            }
            workflowRunId={run.workflowRunId}
          />
        )}
        {!(state.status === "skipped") && !run.workflowRunId && (
          <div className="flex h-full items-center justify-center">
            <p className="text-muted-foreground text-sm">
              Waiting for the workflow to attach to this run…
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
