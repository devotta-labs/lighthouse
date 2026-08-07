"use client";

import {
  ArrowSquareOutIcon,
  CaretRightIcon,
  CheckIcon,
  MinusIcon,
  NotePencilIcon,
  XIcon,
} from "@phosphor-icons/react";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import {
  formatDateTime,
  RunStatusPill,
  useTicker,
  VerdictDot,
} from "@/components/dashboard-atoms";
import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import { PrototypeSwitcher } from "@/components/prototypes/prototype-switcher";
import { formatDuration } from "@/lib/format-duration";
import {
  OVERALL_VERDICT_LABELS,
  type OverallVerdict,
  VERDICT_TEXT_STYLES,
} from "@/lib/triage/status";

type StageStatus = "pending" | "running" | "succeeded" | "failed" | "skipped";
type StageKey = "verifier" | "triage";

interface MockStage {
  error?: string;
  finishedAt?: number;
  startedAt?: number;
  status: StageStatus;
}

interface MockDuplicate {
  confidence: "high" | "medium" | "low";
  rationale: string;
  source: "jira" | "community";
  title: string;
  url: string;
}

interface MockVerdict {
  duplicateCandidates: MockDuplicate[];
  gate: "passed" | "failed";
  rationale: string;
  sources: Array<{ title: string; url: string }>;
  summary: string;
}

interface MockRun {
  finishedAt?: number;
  harness: "claude-code" | "codex";
  rerunNote?: string;
  result?: { overallVerdict: OverallVerdict; summary: string };
  runNumber: number;
  skipVerifier?: boolean;
  stages: Record<StageKey, MockStage>;
  startedAt?: number;
  status: "queued" | "running" | "succeeded" | "failed";
  verifierVerdict?: MockVerdict;
}

const MINUTE = 60_000;
const SECOND = 1000;

const PASSED_VERDICT: MockVerdict = {
  gate: "passed",
  summary: "Clear reproduction steps against 2.41.1; no convincing duplicates.",
  rationale:
    "The report names the affected version, lists numbered steps with expected versus actual behaviour, and attaches a screenshot. The closest Jira ticket describes a different root cause on Android offline sync.",
  duplicateCandidates: [
    {
      source: "jira",
      title: "DHIS2-16241 — Tracker events lost when org unit closes mid-sync",
      url: "https://dhis2.atlassian.net/browse/DHIS2-16241",
      confidence: "low",
      rationale: "Similar symptom but scoped to Android offline sync.",
    },
  ],
  sources: [
    {
      title: "Tracker deployment guide — sync architecture",
      url: "https://docs.dhis2.org/en/implement/tracker-deployment",
    },
  ],
};

const GATED_VERDICT: MockVerdict = {
  gate: "failed",
  summary:
    "No DHIS2 version, no reproduction steps — not enough to attempt triage.",
  rationale:
    "The description is a single sentence with no version, instance type, or steps to reproduce. Two existing reports likely cover the same defect.",
  duplicateCandidates: [
    {
      source: "jira",
      title: "DHIS2-15207 — Dashboard chart legends render blank after upgrade",
      url: "https://dhis2.atlassian.net/browse/DHIS2-15207",
      confidence: "high",
      rationale:
        "Same widget and the same blank-legend symptom, reported two weeks earlier.",
    },
    {
      source: "community",
      title: "Legends missing on dashboards after 2.41 upgrade",
      url: "https://community.dhis2.org/t/legends-missing/58211",
      confidence: "medium",
      rationale:
        "Matching screenshots; the thread has a workaround but no fix.",
    },
  ],
  sources: [
    {
      title: "Data visualizer — legend configuration",
      url: "https://docs.dhis2.org/en/use/data-visualizer",
    },
    {
      title: "CoP: Legends missing after upgrade",
      url: "https://community.dhis2.org/t/legends-missing/58211",
    },
  ],
};

const SCENARIO_KEYS = [
  "queued",
  "verifying",
  "triaging",
  "succeeded",
  "gated",
  "failed",
  "skip-verifier",
] as const;

type ScenarioKey = (typeof SCENARIO_KEYS)[number];

const SCENARIO_LABELS: Record<ScenarioKey, string> = {
  failed: "Failed",
  gated: "Gated",
  queued: "Queued",
  "skip-verifier": "Skip verifier",
  succeeded: "Succeeded",
  triaging: "Triaging",
  verifying: "Verifying",
};

const buildScenario = (key: ScenarioKey, now: number): MockRun => {
  switch (key) {
    case "queued":
      return {
        harness: "claude-code",
        runNumber: 4,
        stages: {
          triage: { status: "pending" },
          verifier: { status: "pending" },
        },
        status: "queued",
      };
    case "verifying":
      return {
        harness: "claude-code",
        runNumber: 4,
        stages: {
          triage: { status: "pending" },
          verifier: { startedAt: now - 83 * SECOND, status: "running" },
        },
        startedAt: now - 83 * SECOND,
        status: "running",
      };
    case "triaging":
      return {
        harness: "claude-code",
        runNumber: 4,
        stages: {
          triage: { startedAt: now - 4.3 * MINUTE, status: "running" },
          verifier: {
            finishedAt: now - 4.3 * MINUTE,
            startedAt: now - 6.5 * MINUTE,
            status: "succeeded",
          },
        },
        startedAt: now - 6.5 * MINUTE,
        status: "running",
        verifierVerdict: PASSED_VERDICT,
      };
    case "succeeded":
      return {
        finishedAt: now - 24 * MINUTE,
        harness: "claude-code",
        result: {
          overallVerdict: "reproduced",
          summary:
            "Reproduced on 2.40.7 and 2.41.1: bar-chart legend labels render as empty boxes whenever the legend set uses custom colour codes.",
        },
        runNumber: 4,
        stages: {
          triage: {
            finishedAt: now - 24 * MINUTE,
            startedAt: now - 40 * MINUTE,
            status: "succeeded",
          },
          verifier: {
            finishedAt: now - 40 * MINUTE,
            startedAt: now - 42 * MINUTE,
            status: "succeeded",
          },
        },
        startedAt: now - 42 * MINUTE,
        status: "succeeded",
        verifierVerdict: PASSED_VERDICT,
      };
    case "gated":
      return {
        finishedAt: now - 178 * MINUTE,
        harness: "codex",
        runNumber: 4,
        stages: {
          triage: { status: "skipped" },
          verifier: {
            finishedAt: now - 178 * MINUTE,
            startedAt: now - 180 * MINUTE,
            status: "succeeded",
          },
        },
        startedAt: now - 180 * MINUTE,
        status: "succeeded",
        verifierVerdict: GATED_VERDICT,
      };
    case "failed":
      return {
        finishedAt: now - 51 * MINUTE,
        harness: "claude-code",
        runNumber: 4,
        stages: {
          triage: {
            error:
              "Sandbox provisioning failed: DHIS2 2.41.1 image pull timed out after 300s",
            finishedAt: now - 51 * MINUTE,
            startedAt: now - 58 * MINUTE,
            status: "failed",
          },
          verifier: {
            finishedAt: now - 58 * MINUTE,
            startedAt: now - 60 * MINUTE,
            status: "succeeded",
          },
        },
        startedAt: now - 60 * MINUTE,
        status: "failed",
        verifierVerdict: PASSED_VERDICT,
      };
    default:
      return {
        finishedAt: now - 9 * MINUTE,
        harness: "claude-code",
        rerunNote:
          "Reporter added versions and steps in the Jira comments — the gap the verifier gated on is closed, go straight to triage.",
        result: {
          overallVerdict: "notReproducible",
          summary:
            "Could not reproduce on 2.40.7, 2.41.1 or dev: legend labels render correctly after importing the reporter's legend set.",
        },
        runNumber: 5,
        skipVerifier: true,
        stages: {
          triage: {
            finishedAt: now - 9 * MINUTE,
            startedAt: now - 26 * MINUTE,
            status: "succeeded",
          },
          verifier: { status: "skipped" },
        },
        startedAt: now - 26 * MINUTE,
        status: "succeeded",
      };
  }
};

type Outcome =
  | { kind: "queued" }
  | { kind: "live"; stage: StageKey }
  | { kind: "verdict"; verdict: OverallVerdict; summary: string }
  | { kind: "gated"; summary: string }
  | { kind: "failed"; error: string };

const runOutcome = (run: MockRun): Outcome => {
  if (run.status === "queued") {
    return { kind: "queued" };
  }
  if (run.status === "running") {
    return {
      kind: "live",
      stage: run.stages.verifier.status === "running" ? "verifier" : "triage",
    };
  }
  if (run.status === "failed") {
    const failedStage =
      run.stages.verifier.status === "failed"
        ? run.stages.verifier
        : run.stages.triage;
    return {
      kind: "failed",
      error: failedStage.error ?? "The run failed without reporting an error.",
    };
  }
  if (
    run.verifierVerdict?.gate === "failed" &&
    run.stages.triage.status === "skipped"
  ) {
    return { kind: "gated", summary: run.verifierVerdict.summary };
  }
  return {
    kind: "verdict",
    summary: run.result?.summary ?? "",
    verdict: run.result?.overallVerdict ?? "needsHuman",
  };
};

const STAGE_TITLES: Record<StageKey, string> = {
  triage: "Triage",
  verifier: "Verifier",
};

const STAGE_SUBTITLES: Record<StageKey, string> = {
  triage: "Reproduction across DHIS2 versions",
  verifier: "Quality gate & duplicate search",
};

const STAGE_STATUS_LABELS: Record<StageStatus, string> = {
  failed: "Failed",
  pending: "Pending",
  running: "Running",
  skipped: "Skipped",
  succeeded: "Done",
};

const stageDuration = (stage: MockStage, now: number): string | null => {
  if (stage.startedAt === undefined) {
    return null;
  }
  return formatDuration((stage.finishedAt ?? now) - stage.startedAt);
};

const fakeNav = (href: string) => (event: React.MouseEvent<HTMLElement>) => {
  event.preventDefault();
  event.stopPropagation();
  toast.info(`Would navigate to ${href}`);
};

const runHref = (jiraKey: string) => `/triage/${jiraKey}/runs/proto-run-1`;
const stageHref = (jiraKey: string, stage: StageKey) =>
  `${runHref(jiraKey)}/${stage}`;

function Card({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-none border bg-card shadow-xs", className)}>
      {children}
    </section>
  );
}

function StageGlyph({ status }: { status: StageStatus }) {
  if (status === "succeeded") {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/10">
        <CheckIcon className="size-3 text-emerald-600" weight="bold" />
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-red-500/10">
        <XIcon className="size-3 text-red-600" weight="bold" />
      </span>
    );
  }
  if (status === "running") {
    return (
      <span className="relative flex size-5 shrink-0 items-center justify-center">
        <span className="absolute size-2.5 animate-ping rounded-full bg-blue-500/50" />
        <span className="size-2 rounded-full bg-blue-500" />
      </span>
    );
  }
  if (status === "skipped") {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center">
        <MinusIcon className="size-3 text-muted-foreground/60" weight="bold" />
      </span>
    );
  }
  return (
    <span className="flex size-5 shrink-0 items-center justify-center">
      <span className="size-2 rounded-full ring-1 ring-muted-foreground/40" />
    </span>
  );
}

function GateChip({ gate }: { gate: "passed" | "failed" }) {
  if (gate === "passed") {
    return (
      <span className="inline-flex shrink-0 items-center rounded-full bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-600 text-xs">
        Gate passed
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full bg-amber-500/15 px-2 py-0.5 font-medium text-amber-600 text-xs dark:text-amber-500">
      Gated — needs human
    </span>
  );
}

const CONFIDENCE_STYLES: Record<MockDuplicate["confidence"], string> = {
  high: "bg-amber-500/15 text-amber-600 dark:text-amber-500",
  low: "bg-muted text-muted-foreground/70",
  medium: "bg-muted text-muted-foreground",
};

function ConfidenceBadge({
  confidence,
}: {
  confidence: MockDuplicate["confidence"];
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-1.5 py-0.5 font-medium text-[10px] uppercase tracking-wide",
        CONFIDENCE_STYLES[confidence]
      )}
    >
      {confidence}
    </span>
  );
}

function RerunNote({ note }: { note: string }) {
  return (
    <div className="flex items-start gap-2 border-t bg-muted/30 px-4 py-2.5">
      <NotePencilIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <p className="text-muted-foreground text-xs leading-relaxed">
        <span className="font-medium text-foreground">Rerun note</span> — {note}
      </p>
    </div>
  );
}

function RunHeader({
  jiraKey,
  run,
  now,
}: {
  jiraKey: string;
  run: MockRun;
  now: number;
}) {
  const duration =
    run.startedAt === undefined
      ? null
      : formatDuration((run.finishedAt ?? now) - run.startedAt);

  return (
    <div className="flex items-center gap-2.5 px-4 pt-3 pb-2.5">
      <span className="font-mono text-muted-foreground text-xs">
        Run #{run.runNumber}
      </span>
      <RunStatusPill status={run.status} />
      <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
        <HarnessIcon className="size-3.5" provider={run.harness} />
        {HARNESS_LABELS[run.harness]}
      </span>
      <span className="ml-auto text-muted-foreground text-xs tabular-nums">
        {run.finishedAt ? `${formatDateTime(run.finishedAt)} · ` : null}
        {duration}
      </span>
      <a
        className="flex items-center gap-1 font-medium text-xs transition-colors hover:text-muted-foreground"
        href={runHref(jiraKey)}
        onClick={fakeNav(runHref(jiraKey))}
      >
        Run dashboard
        <ArrowSquareOutIcon className="size-3" />
      </a>
    </div>
  );
}

function stageSubline(run: MockRun, stage: StageKey): string | null {
  const state = run.stages[stage];
  if (stage === "verifier") {
    if (state.status === "running") {
      return "Searching Jira, the Community of Practice and the docs…";
    }
    if (state.status === "skipped") {
      return "Skipped — this rerun went straight to triage.";
    }
    return run.verifierVerdict?.summary ?? null;
  }
  if (state.status === "running") {
    return "Reproducing the ticket across DHIS2 versions…";
  }
  if (state.status === "pending") {
    return run.stages.verifier.status === "running"
      ? "Waiting for the verifier."
      : null;
  }
  if (state.status === "skipped") {
    return "Skipped — the verifier gated this run.";
  }
  if (state.status === "failed") {
    return state.error ?? "The stage failed without reporting an error.";
  }
  return run.result?.summary ?? null;
}

function RailStageRow({
  jiraKey,
  run,
  stage,
  now,
  isLast,
}: {
  jiraKey: string;
  run: MockRun;
  stage: StageKey;
  now: number;
  isLast: boolean;
}) {
  const state = run.stages[stage];
  const subline = stageSubline(run, stage);
  const duration = stageDuration(state, now);
  const clickable = state.status !== "pending" && state.status !== "skipped";
  const href = stageHref(jiraKey, stage);

  const content = (
    <>
      <div className="flex items-baseline gap-2">
        <span
          className={cn(
            "font-medium text-sm",
            state.status === "skipped" && "text-muted-foreground/70",
            state.status === "pending" && "text-muted-foreground"
          )}
        >
          {STAGE_TITLES[stage]}
        </span>
        <span className="text-muted-foreground text-xs">
          {STAGE_SUBTITLES[stage]}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-2 text-muted-foreground text-xs tabular-nums">
          {duration}
          <span
            className={cn(
              state.status === "running" && "font-medium text-blue-600",
              state.status === "failed" && "font-medium text-red-600"
            )}
          >
            {STAGE_STATUS_LABELS[state.status]}
          </span>
          {clickable && (
            <CaretRightIcon className="size-3 text-muted-foreground/60" />
          )}
        </span>
      </div>
      {subline && (
        <p
          className={cn(
            "mt-1 text-muted-foreground text-xs leading-relaxed",
            state.status === "failed" &&
              "break-words font-mono text-red-600 dark:text-red-500"
          )}
        >
          {subline}
        </p>
      )}
      {stage === "verifier" && run.verifierVerdict && (
        <div className="mt-1.5">
          <GateChip gate={run.verifierVerdict.gate} />
        </div>
      )}
    </>
  );

  return (
    <div className="flex gap-3">
      <div className="flex flex-col items-center">
        <StageGlyph status={state.status} />
        {!isLast && (
          <div
            className={cn(
              "relative w-px flex-1",
              state.status === "succeeded" ? "bg-emerald-500/40" : "bg-border"
            )}
          >
            {state.status === "running" && (
              <motion.span
                animate={{ opacity: [0, 1, 0], top: ["0%", "90%"] }}
                className="absolute left-1/2 size-1 -translate-x-1/2 rounded-full bg-blue-500"
                transition={{
                  duration: 1.6,
                  ease: "easeInOut",
                  repeat: Number.POSITIVE_INFINITY,
                }}
              />
            )}
          </div>
        )}
      </div>
      {clickable ? (
        <a
          className="-mx-2 mb-4 min-w-0 flex-1 rounded-md px-2 pb-1 transition-colors hover:bg-muted/40"
          href={href}
          onClick={fakeNav(href)}
        >
          {content}
        </a>
      ) : (
        <div className="mb-4 min-w-0 flex-1 pb-1">{content}</div>
      )}
    </div>
  );
}

function RailOutcomeRow({ jiraKey, run }: { jiraKey: string; run: MockRun }) {
  const outcome = runOutcome(run);
  const href = runHref(jiraKey);

  if (outcome.kind === "queued" || outcome.kind === "live") {
    return (
      <div className="flex gap-3">
        <span className="flex size-5 shrink-0 items-center justify-center">
          <span className="size-2 rounded-full ring-1 ring-muted-foreground/40" />
        </span>
        <p className="pb-1 text-muted-foreground text-xs">
          {outcome.kind === "queued"
            ? "Waiting for a worker to pick this run up."
            : "The outcome lands here when the run finishes."}
        </p>
      </div>
    );
  }

  const headline = () => {
    if (outcome.kind === "failed") {
      return <span className="text-red-600 dark:text-red-500">Run failed</span>;
    }
    if (outcome.kind === "gated") {
      return (
        <span className="text-amber-600 dark:text-amber-500">
          Gated — needs human review
        </span>
      );
    }
    return (
      <span
        className={cn(
          "flex items-center gap-2",
          VERDICT_TEXT_STYLES[outcome.verdict]
        )}
      >
        <VerdictDot verdict={outcome.verdict} />
        {OVERALL_VERDICT_LABELS[outcome.verdict]}
      </span>
    );
  };

  const summary = () => {
    if (outcome.kind === "failed") {
      return outcome.error;
    }
    if (outcome.kind === "gated") {
      return outcome.summary;
    }
    return outcome.summary;
  };

  return (
    <div className="flex gap-3">
      <span className="flex size-5 shrink-0 items-center justify-center">
        <span
          className={cn(
            "size-2.5 rounded-full",
            outcome.kind === "failed" && "bg-red-500",
            outcome.kind === "gated" && "bg-amber-500",
            outcome.kind === "verdict" && "bg-foreground"
          )}
        />
      </span>
      <a
        className="-mx-2 min-w-0 flex-1 rounded-md px-2 pb-1 transition-colors hover:bg-muted/40"
        href={href}
        onClick={fakeNav(href)}
      >
        <div className="flex items-center font-semibold text-sm">
          {headline()}
          <CaretRightIcon className="ml-auto size-3 text-muted-foreground/60" />
        </div>
        <p
          className={cn(
            "mt-1 text-muted-foreground text-xs leading-relaxed",
            outcome.kind === "failed" &&
              "break-words font-mono text-red-600 dark:text-red-500"
          )}
        >
          {summary()}
        </p>
      </a>
    </div>
  );
}

function VariantRail({ jiraKey, run }: { jiraKey: string; run: MockRun }) {
  const now = useTicker(run.status === "running");

  return (
    <Card>
      <RunHeader jiraKey={jiraKey} now={now} run={run} />
      <div className="border-t px-4 pt-4 pb-4">
        <RailStageRow
          isLast={false}
          jiraKey={jiraKey}
          now={now}
          run={run}
          stage="verifier"
        />
        <RailStageRow
          isLast={false}
          jiraKey={jiraKey}
          now={now}
          run={run}
          stage="triage"
        />
        <RailOutcomeRow jiraKey={jiraKey} run={run} />
      </div>
      {run.rerunNote && <RerunNote note={run.rerunNote} />}
    </Card>
  );
}

function outcomeHeadline(outcome: Outcome): {
  className: string;
  live: boolean;
  text: string;
} {
  switch (outcome.kind) {
    case "queued":
      return {
        className: "text-muted-foreground",
        live: false,
        text: "Queued",
      };
    case "live":
      return {
        className: "text-foreground",
        live: true,
        text:
          outcome.stage === "verifier"
            ? "Checking ticket quality…"
            : "Reproducing the ticket…",
      };
    case "gated":
      return {
        className: "text-amber-600 dark:text-amber-500",
        live: false,
        text: "Gated — needs human review",
      };
    case "failed":
      return {
        className: "text-red-600 dark:text-red-500",
        live: false,
        text: "Run failed",
      };
    default:
      return {
        className: VERDICT_TEXT_STYLES[outcome.verdict],
        live: false,
        text: OVERALL_VERDICT_LABELS[outcome.verdict],
      };
  }
}

function outcomeSummary(outcome: Outcome, _run: MockRun): string | null {
  if (outcome.kind === "failed") {
    return outcome.error;
  }
  if (outcome.kind === "gated") {
    return outcome.summary;
  }
  if (outcome.kind === "verdict") {
    return outcome.summary;
  }
  if (outcome.kind === "live" && outcome.stage === "verifier") {
    return "The verifier is checking quality and searching Jira, the Community of Practice and the docs for duplicates.";
  }
  if (outcome.kind === "live") {
    return "The triage agent is reproducing the ticket across DHIS2 versions.";
  }
  return "Waiting for a worker to pick this run up.";
}

function OutcomeStageRow({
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
  const clickable = state.status !== "pending" && state.status !== "skipped";
  const href = stageHref(jiraKey, stage);
  const gate =
    stage === "verifier" && run.verifierVerdict
      ? run.verifierVerdict.gate
      : null;

  const row = (
    <>
      <StageGlyph status={state.status} />
      <span
        className={cn(
          "font-medium text-xs",
          (state.status === "pending" || state.status === "skipped") &&
            "text-muted-foreground"
        )}
      >
        {STAGE_TITLES[stage]}
      </span>
      {gate === "failed" && (
        <span className="font-medium text-amber-600 text-xs dark:text-amber-500">
          gate failed
        </span>
      )}
      <span className="ml-auto flex items-center gap-2 text-muted-foreground text-xs tabular-nums">
        {duration}
        <span className="w-14 text-right">
          {STAGE_STATUS_LABELS[state.status]}
        </span>
        <CaretRightIcon
          className={cn(
            "size-3 text-muted-foreground/60",
            !clickable && "invisible"
          )}
        />
      </span>
    </>
  );

  if (!clickable) {
    return (
      <div className="flex items-center gap-2.5 border-t px-4 py-2.5">
        {row}
      </div>
    );
  }

  return (
    <a
      className="flex items-center gap-2.5 border-t px-4 py-2.5 transition-colors hover:bg-muted/40"
      href={href}
      onClick={fakeNav(href)}
    >
      {row}
    </a>
  );
}

function VariantOutcomeFirst({
  jiraKey,
  run,
  scenario,
}: {
  jiraKey: string;
  run: MockRun;
  scenario: ScenarioKey;
}) {
  const now = useTicker(run.status === "running");
  const outcome = runOutcome(run);
  const headline = outcomeHeadline(outcome);
  const summary = outcomeSummary(outcome, run);
  const href = runHref(jiraKey);

  return (
    <Card>
      <a className="block px-4 pt-4 pb-4" href={href} onClick={fakeNav(href)}>
        <div className="flex items-center gap-2 text-muted-foreground text-xs">
          Latest run
          <span className="flex items-center gap-1.5">
            <HarnessIcon className="size-3.5" provider={run.harness} />
            {HARNESS_LABELS[run.harness]}
          </span>
          <span className="ml-auto tabular-nums">
            {run.finishedAt
              ? formatDateTime(run.finishedAt)
              : run.startedAt !== undefined &&
                formatDuration(now - run.startedAt)}
          </span>
        </div>
        <AnimatePresence initial={false} mode="wait">
          <motion.div
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            initial={{ opacity: 0, y: 4 }}
            key={scenario}
            transition={{ duration: 0.15 }}
          >
            <h2
              className={cn(
                "mt-2 flex items-center gap-2.5 font-semibold text-xl",
                headline.className
              )}
            >
              {headline.live && (
                <span className="relative flex size-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-50" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-blue-500" />
                </span>
              )}
              {headline.text}
            </h2>
            {summary && (
              <p
                className={cn(
                  "mt-1.5 max-w-2xl text-muted-foreground text-xs leading-relaxed",
                  outcome.kind === "failed" &&
                    "break-words font-mono text-red-600 dark:text-red-500"
                )}
              >
                {summary}
              </p>
            )}
          </motion.div>
        </AnimatePresence>
      </a>
      <OutcomeStageRow jiraKey={jiraKey} now={now} run={run} stage="verifier" />
      <OutcomeStageRow jiraKey={jiraKey} now={now} run={run} stage="triage" />
      {run.rerunNote && <RerunNote note={run.rerunNote} />}
    </Card>
  );
}

function SkeletonLines() {
  return (
    <div className="space-y-1.5">
      <div className="h-2 w-3/4 animate-pulse rounded bg-muted" />
      <div className="h-2 w-1/2 animate-pulse rounded bg-muted" />
    </div>
  );
}

function DuplicateRow({ duplicate }: { duplicate: MockDuplicate }) {
  return (
    <a
      className="flex items-start gap-2 rounded-md border px-2.5 py-1.5 transition-colors hover:bg-muted/40"
      href={duplicate.url}
      onClick={fakeNav(duplicate.url)}
    >
      <span className="mt-0.5 shrink-0 rounded-md bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
        {duplicate.source === "jira" ? "Jira" : "CoP"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs">{duplicate.title}</span>
        <span className="block text-[11px] text-muted-foreground">
          {duplicate.rationale}
        </span>
      </span>
      <ConfidenceBadge confidence={duplicate.confidence} />
    </a>
  );
}

function StageCard({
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
  const href = stageHref(jiraKey, stage);
  const clickable = state.status !== "pending" && state.status !== "skipped";
  const verdict = stage === "verifier" ? run.verifierVerdict : undefined;

  const body = () => {
    if (state.status === "running") {
      return (
        <div className="px-4 pb-3.5">
          <p className="mb-2 text-muted-foreground text-xs">
            {stage === "verifier"
              ? "Searching Jira, the Community of Practice and the docs…"
              : "Reproducing the ticket across DHIS2 versions…"}
          </p>
          <SkeletonLines />
        </div>
      );
    }
    if (state.status === "failed") {
      return (
        <p className="break-words px-4 pb-3.5 font-mono text-red-600 text-xs leading-relaxed dark:text-red-500">
          {state.error ?? "The stage failed without reporting an error."}
        </p>
      );
    }
    if (state.status === "skipped") {
      return (
        <p className="px-4 pb-3.5 text-muted-foreground text-xs">
          {stage === "verifier"
            ? "Skipped — this rerun went straight to triage."
            : "Skipped — the verifier gated this run."}
        </p>
      );
    }
    if (stage === "verifier" && verdict) {
      return (
        <div className="space-y-2.5 px-4 pb-3.5">
          <p className="font-medium text-sm">{verdict.summary}</p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            {verdict.rationale}
          </p>
          {verdict.duplicateCandidates.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-medium text-muted-foreground text-xs">
                Possible duplicates
              </p>
              {verdict.duplicateCandidates.map((duplicate) => (
                <DuplicateRow duplicate={duplicate} key={duplicate.url} />
              ))}
            </div>
          )}
          <p className="text-muted-foreground text-xs">
            {verdict.sources.length} source
            {verdict.sources.length === 1 ? "" : "s"} consulted
          </p>
        </div>
      );
    }
    if (stage === "triage" && run.result) {
      return (
        <div className="px-4 pb-3.5">
          <p
            className={cn(
              "flex items-center gap-2 font-semibold text-sm",
              VERDICT_TEXT_STYLES[run.result.overallVerdict]
            )}
          >
            <VerdictDot verdict={run.result.overallVerdict} />
            {OVERALL_VERDICT_LABELS[run.result.overallVerdict]}
          </p>
          <p className="mt-1.5 text-muted-foreground text-xs leading-relaxed">
            {run.result.summary}
          </p>
        </div>
      );
    }
    if (state.status === "pending") {
      return (
        <p className="px-4 pb-3.5 text-muted-foreground text-xs">
          {stage === "verifier"
            ? "Waiting for a worker."
            : "Starts when the verifier passes the gate."}
        </p>
      );
    }
    return null;
  };

  return (
    <motion.section
      animate={{ opacity: 1 }}
      className={cn(
        "rounded-none border bg-card shadow-xs",
        state.status === "running" && "border-blue-500/40",
        (state.status === "pending" || state.status === "skipped") &&
          "bg-muted/30"
      )}
      initial={{ opacity: 0 }}
      transition={{ delay: stage === "triage" ? 0.06 : 0, duration: 0.2 }}
    >
      <div className="flex items-center gap-2.5 px-4 pt-3 pb-2.5">
        <StageGlyph status={state.status} />
        <span className="font-medium text-sm">{STAGE_TITLES[stage]}</span>
        {stage === "verifier" && verdict && <GateChip gate={verdict.gate} />}
        <span className="ml-auto flex items-center gap-2 text-muted-foreground text-xs tabular-nums">
          {duration}
          <span>{STAGE_STATUS_LABELS[state.status]}</span>
        </span>
        {clickable && (
          <a
            className="flex items-center gap-1 font-medium text-xs transition-colors hover:text-muted-foreground"
            href={href}
            onClick={fakeNav(href)}
          >
            Transcript
            <CaretRightIcon className="size-3" />
          </a>
        )}
      </div>
      {body()}
    </motion.section>
  );
}

function VariantStageCards({
  jiraKey,
  run,
  scenario,
}: {
  jiraKey: string;
  run: MockRun;
  scenario: ScenarioKey;
}) {
  const now = useTicker(run.status === "running");

  return (
    <div className="space-y-0">
      <div className="flex items-center gap-2.5 pb-2">
        <span className="font-mono text-muted-foreground text-xs">
          Run #{run.runNumber}
        </span>
        <RunStatusPill status={run.status} />
        <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
          <HarnessIcon className="size-3.5" provider={run.harness} />
          {HARNESS_LABELS[run.harness]}
        </span>
        <a
          className="ml-auto flex items-center gap-1 font-medium text-xs transition-colors hover:text-muted-foreground"
          href={runHref(jiraKey)}
          onClick={fakeNav(runHref(jiraKey))}
        >
          Run dashboard
          <ArrowSquareOutIcon className="size-3" />
        </a>
      </div>
      <AnimatePresence initial={false} mode="wait">
        <motion.div
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          initial={{ opacity: 0 }}
          key={scenario}
          transition={{ duration: 0.15 }}
        >
          <StageCard jiraKey={jiraKey} now={now} run={run} stage="verifier" />
          <div className="mx-auto h-4 w-px bg-border" />
          <StageCard jiraKey={jiraKey} now={now} run={run} stage="triage" />
          {run.rerunNote && (
            <div className="mt-3 border">
              <RerunNote note={run.rerunNote} />
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

const VARIANTS = [
  { key: "a", name: "Rail timeline" },
  { key: "b", name: "Outcome first" },
  { key: "c", name: "Stage cards" },
];

function ScenarioPicker({
  current,
  onSelect,
}: {
  current: ScenarioKey;
  onSelect: (scenario: ScenarioKey) => void;
}) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-foreground/90 px-2 py-1 text-background shadow-lg">
      {SCENARIO_KEYS.map((key) => (
        <button
          className={cn(
            "rounded-full px-2 py-0.5 font-medium text-[11px] transition-colors",
            key === current
              ? "bg-background text-foreground"
              : "hover:bg-background/15"
          )}
          key={key}
          onClick={() => onSelect(key)}
          type="button"
        >
          {SCENARIO_LABELS[key]}
        </button>
      ))}
    </div>
  );
}

export function RunTimelinePrototype({ jiraKey }: { jiraKey: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [anchor, setAnchor] = useState<number | null>(null);

  useEffect(() => {
    setAnchor(Date.now());
  }, []);

  const variantParam = searchParams.get("variant") ?? "a";
  const variant = VARIANTS.some((entry) => entry.key === variantParam)
    ? variantParam
    : "a";
  const scenarioParam = searchParams.get("scenario");
  const scenario: ScenarioKey = SCENARIO_KEYS.includes(
    scenarioParam as ScenarioKey
  )
    ? (scenarioParam as ScenarioKey)
    : "triaging";

  const selectScenario = (next: ScenarioKey) => {
    const params = new URLSearchParams(searchParams);
    params.set("scenario", next);
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  if (anchor === null) {
    return <Card className="h-44 animate-pulse" />;
  }

  const run = buildScenario(scenario, anchor);

  return (
    <>
      {variant === "a" && <VariantRail jiraKey={jiraKey} run={run} />}
      {variant === "b" && (
        <VariantOutcomeFirst jiraKey={jiraKey} run={run} scenario={scenario} />
      )}
      {variant === "c" && (
        <VariantStageCards jiraKey={jiraKey} run={run} scenario={scenario} />
      )}
      <PrototypeSwitcher current={variant} variants={VARIANTS}>
        <ScenarioPicker current={scenario} onSelect={selectScenario} />
      </PrototypeSwitcher>
    </>
  );
}
