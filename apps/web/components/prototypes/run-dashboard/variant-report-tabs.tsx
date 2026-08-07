"use client";

import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";

import { formatDateTime } from "@/components/dashboard-atoms";
import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import {
  ArtifactChip,
  DuplicateItem,
  fakeNav,
  GateChip,
  SourceList,
  Spinner,
  stageHref,
} from "@/components/prototypes/run-dashboard/atoms";
import {
  isGated,
  type MockRun,
  runOutcome,
  STAGE_ACTIVITY,
  TONE_TEXT,
} from "@/components/prototypes/run-dashboard/mock-run";
import {
  RerunDialog,
  useRerunDialog,
} from "@/components/prototypes/run-dashboard/rerun-dialog";
import { formatDuration } from "@/lib/format-duration";
import { CHECK_VERDICT_LABELS, VERDICT_TEXT_STYLES } from "@/lib/triage/status";

function Tabs({ jiraKey, run }: { jiraKey: string; run: MockRun }) {
  const transcriptReady = (stage: "verifier" | "triage") =>
    run.stages[stage].status !== "pending" &&
    run.stages[stage].status !== "skipped";
  return (
    <nav className="flex items-center gap-1 border-b">
      <span className="border-foreground border-b-2 px-3 py-2 font-medium text-sm">
        Overview
      </span>
      {(["verifier", "triage"] as const).map((stage) => (
        <a
          className={cn(
            "px-3 py-2 text-sm transition-colors",
            transcriptReady(stage)
              ? "text-muted-foreground hover:text-foreground"
              : "pointer-events-none text-muted-foreground/40"
          )}
          href={stageHref(jiraKey, stage)}
          key={stage}
          onClick={fakeNav(stageHref(jiraKey, stage))}
        >
          {stage === "verifier" ? "Quality check" : "Reproduction"} transcript
        </a>
      ))}
    </nav>
  );
}

function Headline({
  run,
  now,
  onTriageAnyway,
  onRerun,
}: {
  run: MockRun;
  now: number;
  onTriageAnyway: () => void;
  onRerun: () => void;
}) {
  const outcome = runOutcome(run);
  const gated = isGated(run);

  if (!outcome) {
    const activity =
      run.stages.verifier.status === "running"
        ? STAGE_ACTIVITY.verifier
        : STAGE_ACTIVITY.triage;
    return (
      <div className="space-y-2">
        <h1 className="flex items-center gap-3 font-semibold text-xl">
          <Spinner className="size-4" />
          {run.status === "queued" ? "Waiting for a worker" : `${activity}…`}
        </h1>
        <p className="text-muted-foreground text-sm">
          {run.status === "queued"
            ? `In queue for ${formatDuration(now - run.createdAt)}`
            : "This page fills in as the run progresses."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <h1 className={cn("font-semibold text-xl", TONE_TEXT[outcome.tone])}>
        {outcome.label}
      </h1>
      <p
        className={cn(
          "max-w-3xl text-muted-foreground text-sm leading-relaxed",
          outcome.tone === "red" && "break-words font-mono text-xs"
        )}
      >
        {outcome.summary}
      </p>
      <div className="flex items-center gap-2 pt-1">
        {gated && (
          <Button onClick={onTriageAnyway} size="sm">
            Triage anyway
          </Button>
        )}
        <Button onClick={onRerun} size="sm" variant="outline">
          <ArrowCounterClockwiseIcon />
          Rerun
        </Button>
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="font-medium text-muted-foreground text-xs uppercase tracking-wide">
      {children}
    </h2>
  );
}

function ReproductionSection({ run }: { run: MockRun }) {
  const state = run.stages.triage;
  if (state.status === "skipped" || state.status === "pending") {
    return null;
  }
  return (
    <section className="space-y-3">
      <SectionTitle>Reproduction</SectionTitle>
      {state.status === "running" && (
        <p className="text-muted-foreground text-sm">
          {STAGE_ACTIVITY.triage}…
        </p>
      )}
      {state.status === "failed" && (
        <p className="max-w-3xl break-words font-mono text-red-700 text-xs leading-relaxed dark:text-red-500">
          {state.error ?? "The stage failed without reporting an error."}
        </p>
      )}
      {run.result?.checks.map((check) => (
        <div className="max-w-3xl" key={check.dhis2Version}>
          <div className="flex items-baseline gap-3">
            <span className="font-mono text-sm">{check.dhis2Version}</span>
            <span
              className={cn(
                "font-medium text-xs",
                VERDICT_TEXT_STYLES[check.verdict]
              )}
            >
              {CHECK_VERDICT_LABELS[check.verdict]}
            </span>
            {check.apps.length > 0 && (
              <span className="text-muted-foreground/70 text-xs">
                {check.apps
                  .map((app) => `${app.id}@${app.version}`)
                  .join(" · ")}
              </span>
            )}
          </div>
          <p className="mt-1 text-muted-foreground text-sm leading-relaxed">
            {check.details}
          </p>
        </div>
      ))}
      {run.artifacts.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {run.artifacts.map((artifact) => (
            <ArtifactChip artifact={artifact} key={artifact.displayName} />
          ))}
        </div>
      )}
    </section>
  );
}

function QualityCheckSection({ run }: { run: MockRun }) {
  const state = run.stages.verifier;
  const verdict = run.verifierVerdict;
  if (state.status === "pending") {
    return null;
  }
  return (
    <section className="space-y-3">
      <div className="flex items-center gap-3">
        <SectionTitle>Quality check</SectionTitle>
        {verdict && <GateChip gate={verdict.gate} />}
      </div>
      {state.status === "running" && (
        <p className="text-muted-foreground text-sm">
          {STAGE_ACTIVITY.verifier}…
        </p>
      )}
      {state.status === "skipped" && (
        <p className="max-w-3xl text-muted-foreground text-sm leading-relaxed">
          Skipped — this rerun went straight to reproduction, so there is no
          verdict.
        </p>
      )}
      {verdict && (
        <div className="max-w-3xl space-y-4">
          <p className="text-muted-foreground text-sm leading-relaxed">
            {verdict.rationale}
          </p>
          {verdict.duplicateCandidates.length > 0 && (
            <div className="divide-y rounded-lg border px-3">
              {verdict.duplicateCandidates.map((duplicate) => (
                <DuplicateItem duplicate={duplicate} key={duplicate.url} />
              ))}
            </div>
          )}
          <SourceList sources={verdict.sources} />
        </div>
      )}
    </section>
  );
}

export function VariantReportTabs({
  jiraKey,
  run,
  now,
}: {
  jiraKey: string;
  run: MockRun;
  now: number;
}) {
  const rerun = useRerunDialog();
  const duration =
    run.startedAt === undefined
      ? null
      : formatDuration((run.finishedAt ?? now) - run.startedAt);

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-6">
      <Tabs jiraKey={jiraKey} run={run} />

      <div className="space-y-8 py-6">
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-muted-foreground text-xs">
            <span className="font-mono">Run #{run.runNumber}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1.5">
              <HarnessIcon className="size-3.5" provider={run.harness} />
              {HARNESS_LABELS[run.harness]}
            </span>
            {run.finishedAt && (
              <>
                <span>·</span>
                <span className="tabular-nums">
                  {formatDateTime(run.finishedAt)} · {duration}
                </span>
              </>
            )}
          </div>
          {run.rerunNote && (
            <blockquote className="max-w-3xl border-l-2 pl-3 text-muted-foreground text-sm italic leading-relaxed">
              {run.rerunNote}
            </blockquote>
          )}
          <Headline
            now={now}
            onRerun={() => rerun.open(false)}
            onTriageAnyway={() => rerun.open(true)}
            run={run}
          />
        </div>

        <ReproductionSection run={run} />
        <QualityCheckSection run={run} />
      </div>

      <RerunDialog
        onClose={rerun.close}
        request={rerun.request}
        runNumber={run.runNumber}
      />
    </div>
  );
}
