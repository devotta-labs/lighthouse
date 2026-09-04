"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import { ArrowLeftIcon, WarningCircleIcon } from "@phosphor-icons/react";
import type { api } from "@workspace/backend/convex/_generated/api";
import type { Preloaded } from "convex/react";
import Link from "next/link";

import { RunTranscript } from "@/components/run-transcript";

const STAGE_LABELS = {
  triage: "Reproduction transcript",
  verifier: "Quality-check transcript",
} as const;

export function StageTranscriptView({
  jiraKey,
  preloadedRun,
  runId,
  stage,
}: {
  jiraKey: string;
  preloadedRun: Preloaded<typeof api.runs.watch>;
  runId: string;
  stage: "verifier" | "triage";
}) {
  const data = usePreloadedAuthQuery(preloadedRun);
  const run = data?.run;
  const runHref = `/triage/${jiraKey}/runs/${runId}`;

  if (!(data && run)) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <WarningCircleIcon className="size-8 text-muted-foreground" />
        <p className="text-muted-foreground text-sm">
          This run does not exist.
        </p>
      </div>
    );
  }

  const state = run.stages[stage];
  const transcriptStatus =
    state.status === "pending"
      ? "queued"
      : state.status === "skipped"
        ? "succeeded"
        : state.status;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b px-6 py-3">
        <Link
          className="inline-flex items-center gap-1.5 text-muted-foreground text-xs hover:text-foreground"
          href={runHref}
        >
          <ArrowLeftIcon className="size-3.5" />
          Run dashboard
        </Link>
        <span className="font-mono text-muted-foreground text-xs">
          {jiraKey}
        </span>
        <h1 className="font-medium text-sm">{STAGE_LABELS[stage]}</h1>
      </header>
      <div className="min-h-0 flex-1">
        {state.status === "skipped" ? (
          <div className="flex h-full items-center justify-center">
            <p className="text-muted-foreground text-sm">
              This stage was skipped, so it has no transcript.
            </p>
          </div>
        ) : run.workflowRunId ? (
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
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-muted-foreground text-sm">
              Waiting for the workflow to attach to this run…
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
