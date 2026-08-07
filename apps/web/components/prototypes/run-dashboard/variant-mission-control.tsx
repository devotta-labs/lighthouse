"use client";

import {
  ArrowCounterClockwiseIcon,
  ClockIcon,
  NotePencilIcon,
  PlayIcon,
  ToolboxIcon,
} from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";

import { formatDateTime } from "@/components/dashboard-atoms";
import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import {
  ArtifactChip,
  DuplicateItem,
  GateChip,
  QuietLink,
  SourceList,
  Spinner,
  StageDot,
  stageHref,
} from "@/components/prototypes/run-dashboard/atoms";
import {
  isGated,
  type MockRun,
  STAGE_ACTIVITY,
  STAGE_TITLES,
  type StageKey,
  stageDuration,
} from "@/components/prototypes/run-dashboard/mock-run";
import {
  RerunDialog,
  useRerunDialog,
} from "@/components/prototypes/run-dashboard/rerun-dialog";
import { formatDuration } from "@/lib/format-duration";
import {
  CHECK_VERDICT_LABELS,
  OVERALL_VERDICT_LABELS,
  RUN_STATUS_LABELS,
  RUN_STATUS_STYLES,
  VERDICT_DOT_STYLES,
  VERDICT_TEXT_STYLES,
} from "@/lib/triage/status";

function Card({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border bg-card shadow-xs", className)}>
      {children}
    </section>
  );
}

function CardLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-muted-foreground text-xs">{children}</div>;
}

function VerifierCard({
  jiraKey,
  run,
  onTriageAnyway,
}: {
  jiraKey: string;
  run: MockRun;
  onTriageAnyway: () => void;
}) {
  const verdict = run.verifierVerdict;
  const state = run.stages.verifier;
  const gated = isGated(run);

  return (
    <Card>
      <header className="flex items-center gap-2 px-4 pt-3.5 pb-3">
        <CardLabel>Quality check</CardLabel>
        <span className="ml-auto flex items-center gap-2">
          {state.status === "running" && <Spinner className="size-3" />}
          {verdict && <GateChip gate={verdict.gate} />}
          {state.status === "skipped" && (
            <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground text-xs">
              Skipped
            </span>
          )}
        </span>
      </header>
      {state.status === "running" && (
        <p className="px-4 pb-4 text-muted-foreground text-xs leading-relaxed">
          {STAGE_ACTIVITY.verifier}…
        </p>
      )}
      {state.status === "pending" && (
        <p className="px-4 pb-4 text-muted-foreground text-xs leading-relaxed">
          Starts once a worker picks up the run.
        </p>
      )}
      {state.status === "skipped" && (
        <p className="px-4 pb-4 text-muted-foreground text-xs leading-relaxed">
          Skipped — this rerun went straight to reproduction, so there is no
          verdict.
        </p>
      )}
      {verdict && (
        <>
          <div className="space-y-2 px-4 pb-3">
            <p
              className={cn(
                "font-medium text-sm",
                gated && "text-amber-700 dark:text-amber-500"
              )}
            >
              {verdict.summary}
            </p>
            <p className="text-muted-foreground text-xs leading-relaxed">
              {verdict.rationale}
            </p>
            {gated && (
              <div className="pt-1">
                <Button onClick={onTriageAnyway} size="sm">
                  Triage anyway
                </Button>
              </div>
            )}
          </div>
          {verdict.duplicateCandidates.length > 0 && (
            <div className="border-t px-4 py-3">
              <CardLabel>Possible duplicates</CardLabel>
              <div className="mt-1 divide-y">
                {verdict.duplicateCandidates.map((duplicate) => (
                  <DuplicateItem duplicate={duplicate} key={duplicate.url} />
                ))}
              </div>
            </div>
          )}
          <div className="flex items-start justify-between gap-4 border-t px-4 py-3">
            <div className="min-w-0 space-y-1.5">
              <CardLabel>Sources consulted</CardLabel>
              <SourceList sources={verdict.sources} />
            </div>
            <QuietLink
              className="shrink-0"
              href={stageHref(jiraKey, "verifier")}
            >
              View transcript
            </QuietLink>
          </div>
        </>
      )}
    </Card>
  );
}

function TriageCard({ jiraKey, run }: { jiraKey: string; run: MockRun }) {
  const state = run.stages.triage;
  const result = run.result;

  if (state.status === "skipped" && isGated(run)) {
    return null;
  }

  return (
    <Card>
      <header className="flex items-center gap-2 px-4 pt-3.5 pb-3">
        <CardLabel>Triage result</CardLabel>
        <span className="ml-auto">
          {state.status === "running" && <Spinner className="size-3" />}
        </span>
      </header>
      {state.status === "running" && (
        <p className="px-4 pb-4 text-muted-foreground text-xs leading-relaxed">
          {STAGE_ACTIVITY.triage}…
        </p>
      )}
      {state.status === "pending" && (
        <p className="px-4 pb-4 text-muted-foreground text-xs leading-relaxed">
          Starts once the quality check passes.
        </p>
      )}
      {state.status === "failed" && (
        <p className="break-words px-4 pb-4 font-mono text-red-700 text-xs leading-relaxed dark:text-red-500">
          {state.error ?? "The stage failed without reporting an error."}
        </p>
      )}
      {result && (
        <>
          <div className="space-y-1.5 px-4 pb-3">
            <h2
              className={cn(
                "flex items-center gap-2 font-semibold text-sm",
                VERDICT_TEXT_STYLES[result.overallVerdict]
              )}
            >
              <span
                className={cn(
                  "size-2 rounded-full",
                  VERDICT_DOT_STYLES[result.overallVerdict]
                )}
              />
              {OVERALL_VERDICT_LABELS[result.overallVerdict]}
            </h2>
            <p className="text-muted-foreground text-xs leading-relaxed">
              {result.summary}
            </p>
          </div>
          {result.checks.map((check) => (
            <div className="border-t px-4 py-2.5" key={check.dhis2Version}>
              <div className="flex items-center gap-2.5">
                <span className="font-mono text-xs">{check.dhis2Version}</span>
                <span
                  className={cn(
                    "ml-auto flex items-center gap-1.5 font-medium text-xs",
                    VERDICT_TEXT_STYLES[check.verdict]
                  )}
                >
                  <span
                    className={cn(
                      "size-2 rounded-full",
                      VERDICT_DOT_STYLES[check.verdict]
                    )}
                  />
                  {CHECK_VERDICT_LABELS[check.verdict]}
                </span>
              </div>
              <p className="mt-1.5 text-muted-foreground text-xs leading-relaxed">
                {check.details}
              </p>
            </div>
          ))}
        </>
      )}
      {(result || state.status === "failed") && (
        <div className="flex justify-end border-t px-4 py-2.5">
          <QuietLink href={stageHref(jiraKey, "triage")}>
            View transcript
          </QuietLink>
        </div>
      )}
    </Card>
  );
}

function WidgetRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-muted-foreground [&_svg]:size-3.5">{icon}</span>
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto font-medium tabular-nums">{children}</span>
    </div>
  );
}

function StageMiniRow({
  jiraKey,
  run,
  stage,
  now,
}: {
  jiraKey: string;
  run: MockRun;
  stage: StageKey;
  now: number;
}) {
  const state = run.stages[stage];
  const duration = stageDuration(state, now);
  return (
    <div className="flex items-center gap-2 text-xs">
      <StageDot status={state.status} />
      <QuietLink className="no-underline" href={stageHref(jiraKey, stage)}>
        {STAGE_TITLES[stage]}
      </QuietLink>
      <span className="ml-auto text-muted-foreground/70 tabular-nums">
        {state.status === "skipped" ? "Skipped" : (duration ?? "—")}
      </span>
    </div>
  );
}

export function VariantMissionControl({
  jiraKey,
  run,
  now,
}: {
  jiraKey: string;
  run: MockRun;
  now: number;
}) {
  const rerun = useRerunDialog();
  const elapsed =
    run.startedAt === undefined
      ? null
      : (run.finishedAt ?? now) - run.startedAt;

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-6">
      <header className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="font-semibold text-lg">Run #{run.runNumber}</h1>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 font-medium text-xs",
            RUN_STATUS_STYLES[run.status]
          )}
        >
          {RUN_STATUS_LABELS[run.status]}
        </span>
        <Button
          className="ml-auto"
          onClick={() => rerun.open(false)}
          size="sm"
          variant="outline"
        >
          <ArrowCounterClockwiseIcon />
          Rerun
        </Button>
      </header>

      {run.rerunNote && (
        <div className="mb-4 flex items-start gap-2.5 rounded-xl border bg-muted/40 px-4 py-3">
          <NotePencilIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
          <div className="min-w-0 text-xs leading-relaxed">
            <span className="font-medium">Rerun note</span>
            <span className="text-muted-foreground"> — {run.rerunNote}</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-4">
          <VerifierCard
            jiraKey={jiraKey}
            onTriageAnyway={() => rerun.open(true)}
            run={run}
          />
          <TriageCard jiraKey={jiraKey} run={run} />
        </div>
        <div className="space-y-4">
          <Card>
            <div className="space-y-1.5 px-3 py-2.5">
              <WidgetRow icon={<ToolboxIcon />} label="Harness">
                <span className="inline-flex items-center gap-1.5">
                  <HarnessIcon className="size-3.5" provider={run.harness} />
                  {HARNESS_LABELS[run.harness]}
                </span>
              </WidgetRow>
              <WidgetRow
                icon={<ClockIcon />}
                label={run.finishedAt === undefined ? "Elapsed" : "Duration"}
              >
                {elapsed === null ? "—" : formatDuration(elapsed)}
              </WidgetRow>
              <WidgetRow icon={<PlayIcon />} label="Started at">
                {run.startedAt === undefined
                  ? "—"
                  : formatDateTime(run.startedAt)}
              </WidgetRow>
            </div>
            <div className="space-y-2 border-t px-3 py-2.5">
              <CardLabel>Stages</CardLabel>
              <StageMiniRow
                jiraKey={jiraKey}
                now={now}
                run={run}
                stage="verifier"
              />
              <StageMiniRow
                jiraKey={jiraKey}
                now={now}
                run={run}
                stage="triage"
              />
            </div>
          </Card>
          {run.artifacts.length > 0 && (
            <Card>
              <div className="flex items-center px-3 py-2.5">
                <CardLabel>Artifacts</CardLabel>
                <span className="ml-auto text-muted-foreground text-xs tabular-nums">
                  {run.artifacts.length}
                </span>
              </div>
              <div className="flex flex-wrap gap-2 border-t px-3 py-2.5">
                {run.artifacts.map((artifact) => (
                  <ArtifactChip
                    artifact={artifact}
                    key={artifact.displayName}
                  />
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>

      <RerunDialog
        onClose={rerun.close}
        request={rerun.request}
        runNumber={run.runNumber}
      />
    </div>
  );
}
