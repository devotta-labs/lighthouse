"use client";

import { CaretDownIcon, CaretRightIcon } from "@phosphor-icons/react";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { formatDateTime, useTicker } from "@/components/dashboard-atoms";
import { HARNESS_LABELS } from "@/components/harness-icon";
import { formatDuration } from "@/lib/format-duration";
import {
  OVERALL_VERDICT_LABELS,
  type OverallVerdict,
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
  createdAt: number;
  finishedAt?: number;
  harness: "claude-code" | "codex";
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
const QUEUE_DELAY = 6 * SECOND;

const PASSED_VERDICT: MockVerdict = {
  duplicateCandidates: [
    {
      confidence: "low",
      rationale: "Similar symptom but scoped to Android offline sync.",
      source: "jira",
      title: "DHIS2-16241 — Tracker events lost when org unit closes mid-sync",
      url: "https://dhis2.atlassian.net/browse/DHIS2-16241",
    },
  ],
  gate: "passed",
  rationale:
    "The report names the affected version, lists numbered steps with expected versus actual behaviour, and attaches a screenshot. The closest Jira ticket describes a different root cause on Android offline sync.",
  sources: [
    {
      title: "Tracker deployment guide — sync architecture",
      url: "https://docs.dhis2.org/en/implement/tracker-deployment",
    },
  ],
  summary: "Clear reproduction steps against 2.41.1; no convincing duplicates.",
};

const GATED_VERDICT: MockVerdict = {
  duplicateCandidates: [
    {
      confidence: "high",
      rationale:
        "Same widget and the same blank-legend symptom, reported two weeks earlier.",
      source: "jira",
      title: "DHIS2-15207 — Dashboard chart legends render blank after upgrade",
      url: "https://dhis2.atlassian.net/browse/DHIS2-15207",
    },
    {
      confidence: "medium",
      rationale:
        "Matching screenshots; the thread has a workaround but no fix.",
      source: "community",
      title: "Legends missing on dashboards after 2.41 upgrade",
      url: "https://community.dhis2.org/t/legends-missing/58211",
    },
  ],
  gate: "failed",
  rationale:
    "The description is a single sentence with no version, instance type, or steps to reproduce. Two existing reports likely cover the same defect.",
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
  summary:
    "No DHIS2 version, no reproduction steps — not enough to attempt triage.",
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
        createdAt: now - 45 * SECOND,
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
        createdAt: now - 83 * SECOND - QUEUE_DELAY,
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
        createdAt: now - 6.5 * MINUTE - QUEUE_DELAY,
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
        createdAt: now - 42 * MINUTE - QUEUE_DELAY,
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
        createdAt: now - 180 * MINUTE - QUEUE_DELAY,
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
        createdAt: now - 60 * MINUTE - QUEUE_DELAY,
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
        createdAt: now - 26 * MINUTE - QUEUE_DELAY,
        finishedAt: now - 9 * MINUTE,
        harness: "claude-code",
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

type OutcomeTone = "plain" | "muted" | "amber" | "red";

interface Outcome {
  label: string;
  summary: string;
  tone: OutcomeTone;
}

const TONE_TEXT: Record<OutcomeTone, string> = {
  amber: "text-amber-700 dark:text-amber-500",
  muted: "text-muted-foreground",
  plain: "text-foreground",
  red: "text-red-700 dark:text-red-500",
};

const TONE_DOT: Record<OutcomeTone, string> = {
  amber: "bg-amber-600",
  muted: "bg-muted-foreground/50",
  plain: "bg-foreground",
  red: "bg-red-600",
};

const isGated = (run: MockRun): boolean =>
  run.verifierVerdict?.gate === "failed" &&
  run.stages.triage.status === "skipped";

const runOutcome = (run: MockRun): Outcome | null => {
  if (run.status === "queued" || run.status === "running") {
    return null;
  }
  if (run.status === "failed") {
    const failedStage =
      run.stages.verifier.status === "failed"
        ? run.stages.verifier
        : run.stages.triage;
    return {
      label: "Something went wrong",
      summary:
        failedStage.error ?? "The run failed without reporting an error.",
      tone: "red",
    };
  }
  if (isGated(run)) {
    return {
      label: "Needs more information",
      summary: run.verifierVerdict?.summary ?? "",
      tone: "amber",
    };
  }
  const verdict = run.result?.overallVerdict ?? "needsHuman";
  const tone = (): OutcomeTone => {
    if (verdict === "needsHuman") {
      return "amber";
    }
    if (verdict === "notReproducible") {
      return "muted";
    }
    return "plain";
  };
  return {
    label: OVERALL_VERDICT_LABELS[verdict],
    summary: run.result?.summary ?? "",
    tone: tone(),
  };
};

const STAGE_TITLES: Record<StageKey, string> = {
  triage: "Reproduction",
  verifier: "Quality check",
};

const STAGE_ACTIVITY: Record<StageKey, string> = {
  triage: "Trying to reproduce the ticket across DHIS2 versions",
  verifier: "Reading the ticket, searching for duplicates and context",
};

const stageDuration = (stage: MockStage, now: number): string | null => {
  if (stage.startedAt === undefined) {
    return null;
  }
  return formatDuration((stage.finishedAt ?? now) - stage.startedAt);
};

const stageMeta = (run: MockRun, stage: StageKey, now: number): string => {
  const state = run.stages[stage];
  if (state.status === "running" || state.status === "succeeded") {
    return stageDuration(state, now) ?? "";
  }
  if (state.status === "failed") {
    return `Failed · ${stageDuration(state, now) ?? ""}`;
  }
  if (state.status === "skipped") {
    return "Skipped";
  }
  return stage === "triage" && run.stages.verifier.status === "running"
    ? "Waiting"
    : "";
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

function Spinner({ className }: { className?: string }) {
  return (
    <motion.svg
      animate={{ rotate: 360 }}
      className={cn("size-2.5 text-muted-foreground", className)}
      transition={{
        duration: 2,
        ease: "linear",
        repeat: Number.POSITIVE_INFINITY,
      }}
      viewBox="0 0 16 16"
    >
      <title>Running</title>
      <circle
        cx="8"
        cy="8"
        fill="none"
        r="6.25"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2"
      />
      <path
        d="M8 1.75 A 6.25 6.25 0 0 1 14.25 8"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </motion.svg>
  );
}

function RailDot({ status }: { status: StageStatus }) {
  if (status === "running") {
    return <Spinner />;
  }
  return (
    <span
      className={cn(
        "size-1.5 rounded-full",
        status === "succeeded" && "bg-foreground",
        status === "failed" && "bg-red-600",
        status === "skipped" && "bg-border",
        status === "pending" && "bg-transparent ring-1 ring-border"
      )}
    />
  );
}

function Reveal({
  children,
  open,
}: {
  children: React.ReactNode;
  open: boolean;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          animate={{ height: "auto", opacity: 1 }}
          className="overflow-hidden"
          exit={{ height: 0, opacity: 0 }}
          initial={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.25, 0.1, 0.25, 1] }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function QuietLink({
  href,
  children,
  className,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a
      className={cn(
        "text-muted-foreground text-xs underline decoration-border underline-offset-2 transition-colors hover:text-foreground",
        className
      )}
      href={href}
      onClick={fakeNav(href)}
    >
      {children}
    </a>
  );
}

function RunMetaHeader({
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
  const statusText = (): string => {
    if (run.status === "queued") {
      return "Queued";
    }
    if (run.status === "running") {
      return `Running · ${duration ?? ""}`;
    }
    return run.finishedAt
      ? `${formatDateTime(run.finishedAt)} · ${duration}`
      : "";
  };

  return (
    <div className="flex items-baseline gap-2 px-4 pt-3 pb-2 text-muted-foreground text-xs">
      <span className="font-mono">Run #{run.runNumber}</span>
      <span>·</span>
      <span className="tabular-nums">{statusText()}</span>
      <span>·</span>
      <span>{HARNESS_LABELS[run.harness]}</span>
      <span className="ml-auto">
        <QuietLink href={runHref(jiraKey)}>Run dashboard</QuietLink>
      </span>
    </div>
  );
}

function VerifierDetail({ jiraKey, run }: { jiraKey: string; run: MockRun }) {
  const verdict = run.verifierVerdict;
  const state = run.stages.verifier;

  if (state.status === "running") {
    return (
      <p className="text-muted-foreground text-xs leading-relaxed">
        {STAGE_ACTIVITY.verifier}…
      </p>
    );
  }
  if (state.status === "skipped") {
    return (
      <p className="text-muted-foreground text-xs leading-relaxed">
        Skipped — this rerun went straight to reproduction.
      </p>
    );
  }
  if (state.status === "pending") {
    return (
      <p className="text-muted-foreground text-xs leading-relaxed">
        Starts once a worker picks up the run.
      </p>
    );
  }
  if (!verdict) {
    return null;
  }

  return (
    <div className="space-y-2.5">
      <p className="text-foreground text-xs leading-relaxed">
        {verdict.summary}
      </p>
      <p className="text-muted-foreground text-xs leading-relaxed">
        {verdict.rationale}
      </p>
      {verdict.duplicateCandidates.length > 0 && (
        <div className="space-y-1">
          {verdict.duplicateCandidates.map((duplicate) => (
            <p
              className="text-muted-foreground text-xs leading-relaxed"
              key={duplicate.url}
            >
              <span className="text-muted-foreground/70">
                {duplicate.confidence} ·{" "}
              </span>
              <QuietLink href={duplicate.url}>{duplicate.title}</QuietLink>
            </p>
          ))}
        </div>
      )}
      <p className="text-muted-foreground/70 text-xs">
        {verdict.sources.length} source
        {verdict.sources.length === 1 ? "" : "s"} consulted ·{" "}
        <QuietLink href={stageHref(jiraKey, "verifier")}>
          View transcript
        </QuietLink>
      </p>
    </div>
  );
}

function TriageDetail({ jiraKey, run }: { jiraKey: string; run: MockRun }) {
  const state = run.stages.triage;

  if (state.status === "running") {
    return (
      <p className="text-muted-foreground text-xs leading-relaxed">
        {STAGE_ACTIVITY.triage}…
      </p>
    );
  }
  if (state.status === "pending") {
    return (
      <p className="text-muted-foreground text-xs leading-relaxed">
        Starts once the quality check passes.
      </p>
    );
  }
  if (state.status === "skipped") {
    return (
      <p className="text-muted-foreground text-xs leading-relaxed">
        {isGated(run)
          ? "Skipped — the ticket needs more information first."
          : "Skipped."}
      </p>
    );
  }
  if (state.status === "failed") {
    return (
      <p className="break-words font-mono text-red-700 text-xs leading-relaxed dark:text-red-500">
        {state.error ?? "The stage failed without reporting an error."}
      </p>
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-foreground text-xs leading-relaxed">
        {run.result?.summary}
      </p>
      <p className="text-muted-foreground/70 text-xs">
        <QuietLink href={stageHref(jiraKey, "triage")}>
          View transcript
        </QuietLink>
      </p>
    </div>
  );
}

function StageDetail({
  jiraKey,
  run,
  stage,
}: {
  jiraKey: string;
  run: MockRun;
  stage: StageKey;
}) {
  if (stage === "verifier") {
    return <VerifierDetail jiraKey={jiraKey} run={run} />;
  }
  return <TriageDetail jiraKey={jiraKey} run={run} />;
}

const stageOneLiner = (run: MockRun, stage: StageKey): string | null => {
  const state = run.stages[stage];
  if (stage === "verifier") {
    if (state.status === "succeeded" && run.verifierVerdict) {
      return run.verifierVerdict.gate === "failed"
        ? "Not enough information"
        : "Passed";
    }
    return null;
  }
  if (state.status === "succeeded" && run.result) {
    return OVERALL_VERDICT_LABELS[run.result.overallVerdict];
  }
  return null;
};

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
    <div className="flex gap-3">
      <div className="flex w-2.5 flex-col items-center">
        <div className="flex h-[30px] items-center">{dot}</div>
        {!isLast && <div className="w-px flex-1 bg-border" />}
      </div>
      <div className="min-w-0 flex-1 pb-2">{children}</div>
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
      <div className="flex h-[30px] items-center gap-2">
        <span className="text-foreground text-sm">Queued</span>
        {waiting && (
          <span className="text-muted-foreground text-xs">
            Waiting for a worker to pick this up
          </span>
        )}
        <span className="ml-auto text-muted-foreground/70 text-xs tabular-nums">
          {formatDuration(queuedFor)}
        </span>
      </div>
    </RailRow>
  );
}

function AccordionStage({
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
  isLast?: boolean;
}) {
  const state = run.stages[stage];
  const [open, setOpen] = useState(state.status === "running");
  const meta = stageMeta(run, stage, now);
  const oneLiner = stageOneLiner(run, stage);
  const gatedTone =
    stage === "verifier" && run.verifierVerdict?.gate === "failed";

  return (
    <RailRow dot={<RailDot status={state.status} />} isLast={isLast}>
      <button
        className="group flex h-[30px] w-full items-center gap-2 text-left"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <span
          className={cn(
            "text-sm",
            state.status === "pending" || state.status === "skipped"
              ? "text-muted-foreground"
              : "text-foreground"
          )}
        >
          {STAGE_TITLES[stage]}
        </span>
        {oneLiner && (
          <span
            className={cn(
              "text-xs",
              gatedTone
                ? "text-amber-700 dark:text-amber-500"
                : "text-muted-foreground"
            )}
          >
            {oneLiner}
          </span>
        )}
        <span className="ml-auto flex items-center gap-1.5 text-muted-foreground/70 text-xs tabular-nums">
          {meta}
          <CaretDownIcon
            className={cn(
              "size-3 text-muted-foreground/40 transition-transform duration-200 group-hover:text-muted-foreground",
              open && "rotate-180"
            )}
          />
        </span>
      </button>
      <Reveal open={open}>
        <div className="pt-1 pb-2">
          <StageDetail jiraKey={jiraKey} run={run} stage={stage} />
        </div>
      </Reveal>
    </RailRow>
  );
}

function OutcomeRow({ jiraKey, run }: { jiraKey: string; run: MockRun }) {
  const outcome = runOutcome(run);

  if (!outcome) {
    return (
      <RailRow
        dot={
          <span className="size-1.5 rounded-full bg-transparent ring-1 ring-border" />
        }
        isLast
      >
        <p className="flex h-[30px] items-center text-muted-foreground/70 text-xs">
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
      <a
        className="group block"
        href={runHref(jiraKey)}
        onClick={fakeNav(runHref(jiraKey))}
      >
        <span className="flex h-[30px] items-center gap-2">
          <span className={cn("font-medium text-sm", TONE_TEXT[outcome.tone])}>
            {outcome.label}
          </span>
          <CaretRightIcon className="size-3 text-muted-foreground/0 transition-colors group-hover:text-muted-foreground" />
        </span>
        <p
          className={cn(
            "max-w-xl pb-1 text-muted-foreground text-xs leading-relaxed",
            outcome.tone === "red" && "break-words font-mono"
          )}
        >
          {outcome.summary}
        </p>
      </a>
    </RailRow>
  );
}

function ScenarioDock({
  current,
  onSelect,
}: {
  current: ScenarioKey;
  onSelect: (scenario: ScenarioKey) => void;
}) {
  if (process.env.NODE_ENV === "production") {
    return null;
  }
  return (
    <div className="fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-foreground/90 px-2 py-1 text-background shadow-lg">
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

  const isLive =
    anchor !== null &&
    buildScenario(scenario, anchor).status !== "succeeded" &&
    buildScenario(scenario, anchor).status !== "failed";
  const now = useTicker(isLive);

  if (anchor === null) {
    return <Card className="h-32" />;
  }

  const run = buildScenario(scenario, anchor);
  const tick =
    run.status === "running" || run.status === "queued" ? now : anchor;

  return (
    <>
      <Card key={scenario}>
        <RunMetaHeader jiraKey={jiraKey} now={tick} run={run} />
        <div className="px-4 pt-2 pb-3">
          <QueuedRow now={tick} run={run} />
          <AccordionStage
            jiraKey={jiraKey}
            now={tick}
            run={run}
            stage="verifier"
          />
          <AccordionStage
            jiraKey={jiraKey}
            now={tick}
            run={run}
            stage="triage"
          />
          <OutcomeRow jiraKey={jiraKey} run={run} />
        </div>
      </Card>
      <ScenarioDock current={scenario} onSelect={selectScenario} />
    </>
  );
}
