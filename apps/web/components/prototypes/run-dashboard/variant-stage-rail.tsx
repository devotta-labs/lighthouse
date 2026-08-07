"use client";

import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";

import { formatDateTime } from "@/components/dashboard-atoms";
import { HARNESS_LABELS } from "@/components/harness-icon";
import {
  ArtifactChip,
  DuplicateItem,
  QuietLink,
  SourceList,
  Spinner,
  StageDot,
  stageHref,
} from "@/components/prototypes/run-dashboard/atoms";
import {
  isGated,
  type MockRun,
  runOutcome,
  STAGE_ACTIVITY,
  STAGE_TITLES,
  stageDuration,
  TONE_DOT,
  TONE_TEXT,
} from "@/components/prototypes/run-dashboard/mock-run";
import {
  RerunDialog,
  useRerunDialog,
} from "@/components/prototypes/run-dashboard/rerun-dialog";
import { formatDuration } from "@/lib/format-duration";
import { CHECK_VERDICT_LABELS, VERDICT_TEXT_STYLES } from "@/lib/triage/status";

function RailRow({
  dot,
  isLast,
  children,
}: {
  dot: React.ReactNode;
  isLast?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-4">
      <div className="flex w-2.5 flex-col items-center">
        <div className="flex h-[34px] items-center">{dot}</div>
        {!isLast && <div className="w-px flex-1 bg-border" />}
      </div>
      <div className="min-w-0 flex-1 pb-6">{children}</div>
    </div>
  );
}

function RowHeader({
  title,
  meta,
  muted,
}: {
  title: string;
  meta?: React.ReactNode;
  muted?: boolean;
}) {
  return (
    <div className="flex h-[34px] items-center gap-2">
      <span
        className={cn(
          "font-medium text-sm",
          muted ? "text-muted-foreground" : "text-foreground"
        )}
      >
        {title}
      </span>
      <span className="ml-auto flex items-center gap-3 text-muted-foreground/70 text-xs tabular-nums">
        {meta}
      </span>
    </div>
  );
}

function QueuedRow({ run, now }: { run: MockRun; now: number }) {
  const waiting = run.status === "queued";
  const queuedFor = (run.startedAt ?? now) - run.createdAt;
  return (
    <RailRow
      dot={
        waiting ? (
          <Spinner />
        ) : (
          <span className="size-1.5 rounded-full bg-foreground" />
        )
      }
    >
      <RowHeader meta={formatDuration(queuedFor)} title="In queue" />
    </RailRow>
  );
}

function VerifierRow({
  jiraKey,
  run,
  now,
  onTriageAnyway,
}: {
  jiraKey: string;
  run: MockRun;
  now: number;
  onTriageAnyway: () => void;
}) {
  const state = run.stages.verifier;
  const verdict = run.verifierVerdict;
  const gated = isGated(run);
  const meta = (
    <>
      {state.status === "skipped" && "Skipped"}
      {stageDuration(state, now)}
      {(state.status === "succeeded" || state.status === "failed") && (
        <QuietLink href={stageHref(jiraKey, "verifier")}>Transcript</QuietLink>
      )}
    </>
  );

  return (
    <RailRow dot={<StageDot status={state.status} />}>
      <RowHeader
        meta={meta}
        muted={state.status === "pending" || state.status === "skipped"}
        title={STAGE_TITLES.verifier}
      />
      {state.status === "running" && (
        <p className="text-muted-foreground text-xs leading-relaxed">
          {STAGE_ACTIVITY.verifier}…
        </p>
      )}
      {state.status === "pending" && (
        <p className="text-muted-foreground text-xs leading-relaxed">
          Starts once a worker picks up the run.
        </p>
      )}
      {state.status === "skipped" && (
        <p className="text-muted-foreground text-xs leading-relaxed">
          Skipped — this rerun went straight to reproduction, so there is no
          verdict.
        </p>
      )}
      {verdict && (
        <div className="space-y-3">
          <p
            className={cn(
              "font-medium text-sm",
              gated && "text-amber-700 dark:text-amber-500"
            )}
          >
            {verdict.summary}
          </p>
          <p className="max-w-2xl text-muted-foreground text-xs leading-relaxed">
            {verdict.rationale}
          </p>
          {verdict.duplicateCandidates.length > 0 && (
            <div>
              <div className="text-muted-foreground text-xs">
                Possible duplicates
              </div>
              <div className="divide-y">
                {verdict.duplicateCandidates.map((duplicate) => (
                  <DuplicateItem duplicate={duplicate} key={duplicate.url} />
                ))}
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <div className="text-muted-foreground text-xs">
              Sources consulted
            </div>
            <SourceList sources={verdict.sources} />
          </div>
          {gated && (
            <Button onClick={onTriageAnyway} size="sm">
              Triage anyway
            </Button>
          )}
        </div>
      )}
    </RailRow>
  );
}

function TriageRow({
  jiraKey,
  run,
  now,
}: {
  jiraKey: string;
  run: MockRun;
  now: number;
}) {
  const state = run.stages.triage;
  const result = run.result;
  const meta = (
    <>
      {state.status === "skipped" && "Skipped"}
      {stageDuration(state, now)}
      {(state.status === "succeeded" || state.status === "failed") && (
        <QuietLink href={stageHref(jiraKey, "triage")}>Transcript</QuietLink>
      )}
    </>
  );

  return (
    <RailRow dot={<StageDot status={state.status} />}>
      <RowHeader
        meta={meta}
        muted={state.status === "pending" || state.status === "skipped"}
        title={STAGE_TITLES.triage}
      />
      {state.status === "running" && (
        <p className="text-muted-foreground text-xs leading-relaxed">
          {STAGE_ACTIVITY.triage}…
        </p>
      )}
      {state.status === "pending" && (
        <p className="text-muted-foreground text-xs leading-relaxed">
          Starts once the quality check passes.
        </p>
      )}
      {state.status === "skipped" && (
        <p className="text-muted-foreground text-xs leading-relaxed">
          {isGated(run)
            ? "Skipped — the ticket needs more information first."
            : "Skipped."}
        </p>
      )}
      {state.status === "failed" && (
        <p className="max-w-2xl break-words font-mono text-red-700 text-xs leading-relaxed dark:text-red-500">
          {state.error ?? "The stage failed without reporting an error."}
        </p>
      )}
      {result && (
        <div className="space-y-3">
          <p className="max-w-2xl text-foreground text-xs leading-relaxed">
            {result.summary}
          </p>
          <div className="max-w-2xl overflow-hidden rounded-lg border">
            {result.checks.map((check, index) => (
              <div
                className={cn("px-3 py-2", index > 0 && "border-t")}
                key={check.dhis2Version}
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs">
                    {check.dhis2Version}
                  </span>
                  <span
                    className={cn(
                      "ml-auto font-medium text-xs",
                      VERDICT_TEXT_STYLES[check.verdict]
                    )}
                  >
                    {CHECK_VERDICT_LABELS[check.verdict]}
                  </span>
                </div>
                <p className="mt-1 text-muted-foreground text-xs leading-relaxed">
                  {check.details}
                </p>
              </div>
            ))}
          </div>
          {run.artifacts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {run.artifacts.map((artifact) => (
                <ArtifactChip artifact={artifact} key={artifact.displayName} />
              ))}
            </div>
          )}
        </div>
      )}
    </RailRow>
  );
}

function OutcomeRow({ run, onRerun }: { run: MockRun; onRerun: () => void }) {
  const outcome = runOutcome(run);
  if (!outcome) {
    return (
      <RailRow
        dot={
          <span className="size-1.5 rounded-full bg-transparent ring-1 ring-border" />
        }
        isLast
      >
        <p className="flex h-[34px] items-center text-muted-foreground/70 text-xs">
          Result pending
        </p>
      </RailRow>
    );
  }
  return (
    <RailRow
      dot={
        <span className={cn("size-1.5 rounded-full", TONE_DOT[outcome.tone])} />
      }
      isLast
    >
      <div className="flex h-[34px] items-center gap-3">
        <span className={cn("font-medium text-sm", TONE_TEXT[outcome.tone])}>
          {outcome.label}
        </span>
        <Button
          className="ml-auto"
          onClick={onRerun}
          size="sm"
          variant="outline"
        >
          <ArrowCounterClockwiseIcon />
          Rerun
        </Button>
      </div>
      <p
        className={cn(
          "max-w-2xl text-muted-foreground text-xs leading-relaxed",
          outcome.tone === "red" && "break-words font-mono"
        )}
      >
        {outcome.summary}
      </p>
    </RailRow>
  );
}

export function VariantStageRail({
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
    <div className="mx-auto w-full max-w-3xl px-6 py-8">
      <header className="mb-6 flex items-baseline gap-2 text-muted-foreground text-xs">
        <span className="font-mono">Run #{run.runNumber}</span>
        <span>·</span>
        <span className="tabular-nums">
          {run.finishedAt
            ? `${formatDateTime(run.finishedAt)} · ${duration}`
            : (duration ?? "Queued")}
        </span>
        <span>·</span>
        <span>{HARNESS_LABELS[run.harness]}</span>
        {run.skipVerifier && (
          <>
            <span>·</span>
            <span>Quality check skipped</span>
          </>
        )}
      </header>

      {run.rerunNote && (
        <RailRow dot={<span className="size-1.5 rounded-full bg-border" />}>
          <RowHeader muted title="Rerun note" />
          <p className="max-w-2xl text-muted-foreground text-xs leading-relaxed">
            {run.rerunNote}
          </p>
        </RailRow>
      )}
      <QueuedRow now={now} run={run} />
      <VerifierRow
        jiraKey={jiraKey}
        now={now}
        onTriageAnyway={() => rerun.open(true)}
        run={run}
      />
      <TriageRow jiraKey={jiraKey} now={now} run={run} />
      <OutcomeRow onRerun={() => rerun.open(false)} run={run} />

      <RerunDialog
        onClose={rerun.close}
        request={rerun.request}
        runNumber={run.runNumber}
      />
    </div>
  );
}
