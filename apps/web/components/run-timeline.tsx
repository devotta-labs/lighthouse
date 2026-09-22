"use client";

import { CaretDownIcon } from "@phosphor-icons/react";
import type { api } from "@workspace/backend/convex/_generated/api";
import { cn } from "@workspace/ui/lib/utils";
import type { FunctionReturnType } from "convex/server";
import { AnimatePresence, MotionConfig, m } from "motion/react";
import Link from "next/link";
import { useId, useState } from "react";

import { useTicker } from "@/components/dashboard-atoms";
import { formatDateTime, runDuration } from "@/components/dashboard-format";
import { HarnessIcon } from "@/components/harness-icon";
import { HARNESS_LABELS } from "@/components/harness-labels";
import { formatDuration } from "@/lib/format-duration";
import {
  OVERALL_VERDICT_LABELS,
  STAGE_DOT_STYLES,
  STAGE_TITLES,
} from "@/lib/triage/status";

type Dashboard = NonNullable<FunctionReturnType<typeof api.tickets.dashboard>>;

type Run = Dashboard["runs"][number];

type Stage = "verifier" | "triage";

const DISCLOSURE_TRANSITION = {
  duration: 0.24,
  ease: [0.32, 0.72, 0, 1] as const,
};

const Spinner = () => (
  <span className="border-muted-foreground/25 border-t-muted-foreground size-2.5 animate-spin rounded-full border-2" />
);

const RailDot = ({ status }: { status: Run["stages"][Stage]["status"] }) => {
  if (status === "running") {
    return <Spinner />;
  }

  return (
    <span className={cn("size-1.5 rounded-full", STAGE_DOT_STYLES[status])} />
  );
};

const RailRow = ({
  children,
  dot,
  last = false,
}: {
  children: React.ReactNode;
  dot: React.ReactNode;
  last?: boolean;
}) => (
  <div className="flex gap-3">
    <div className="flex w-2.5 flex-col items-center">
      <div className="flex h-[30px] items-center">{dot}</div>
      {!last && <div className="bg-border w-px flex-1" />}
    </div>
    <div className="min-w-0 flex-1 pb-2">{children}</div>
  </div>
);

const StageRow = ({
  jiraKey,
  now,
  run,
  stage,
}: {
  jiraKey: string;
  now: number;
  run: Run;
  stage: Stage;
}) => {
  const state = run.stages[stage];
  const [open, setOpen] = useState(false);
  const contentId = useId();

  const duration =
    state.startedAt === undefined
      ? null
      : formatDuration((state.finishedAt ?? now) - state.startedAt);

  const metadata = (() => {
    if (state.status === "skipped") {
      return "Skipped" as const;
    }

    if (state.status === "failed") {
      return `Failed${duration ? ` · ${duration}` : ""}`;
    }

    return duration ?? "";
  })();

  const hasTranscript =
    state.status === "running" ||
    state.status === "succeeded" ||
    state.status === "failed";

  const transcriptHref = `/triage/${jiraKey}/runs/${run._id}/${stage}`;

  return (
    <RailRow dot={<RailDot status={state.status} />}>
      <button
        aria-controls={hasTranscript ? contentId : undefined}
        aria-expanded={hasTranscript ? open : undefined}
        className="group flex h-[30px] w-full items-center gap-2 text-left"
        disabled={!hasTranscript}
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <span
          className={cn(
            "text-xs font-medium",
            (state.status === "pending" || state.status === "skipped") &&
              "text-muted-foreground"
          )}
        >
          {STAGE_TITLES[stage]}
        </span>
        <span className="text-muted-foreground/70 ml-auto flex items-center gap-1.5 text-xs tabular-nums">
          {metadata}
          {hasTranscript && (
            <CaretDownIcon
              className={cn(
                "size-3 transition-transform",
                open && "rotate-180"
              )}
            />
          )}
        </span>
      </button>
      <AnimatePresence initial={false}>
        {hasTranscript && open && (
          <m.div
            layout
            animate={{ opacity: 1 }}
            className="overflow-hidden"
            exit={{ opacity: 0 }}
            id={contentId}
            initial={{ opacity: 0 }}
            transition={DISCLOSURE_TRANSITION}
          >
            <div className="pt-1 pb-2 text-xs leading-relaxed">
              <Link
                className="text-muted-foreground decoration-border hover:text-foreground underline underline-offset-2"
                href={transcriptHref}
              >
                View transcript
              </Link>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </RailRow>
  );
};

const finishedOutcome = (run: Run) => {
  const gated =
    run.verifierVerdict?.gate === "failed" &&
    run.stages.triage.status === "skipped";

  const label = (() => {
    if (run.status === "failed") {
      return "Something went wrong" as const;
    }

    if (gated) {
      return "Needs more information" as const;
    }

    if (run.result) {
      return OVERALL_VERDICT_LABELS[run.result.overallVerdict];
    }

    return "Run finished" as const;
  })();

  const summary =
    run.error ?? run.verifierVerdict?.summary ?? run.result?.summary ?? "";

  const tone = (() => {
    if (run.status === "failed") {
      return "red" as const;
    }

    if (gated || run.result?.overallVerdict === "needsHuman") {
      return "amber" as const;
    }

    return "plain" as const;
  })();

  return { label, summary, tone };
};

const FinishedOutcomeRow = ({ run }: { run: Run }) => {
  const [open, setOpen] = useState(false);
  const contentId = useId();

  if (
    run.status === "queued" ||
    run.status === "running" ||
    run.status === "cancelling"
  ) {
    return null;
  }

  const { label, summary, tone } = finishedOutcome(run);

  return (
    <RailRow
      dot={
        <span
          className={cn(
            "size-1.5 rounded-full",
            tone === "red" && "bg-destructive",
            tone === "amber" && "bg-warning",
            tone === "plain" && "bg-foreground"
          )}
        />
      }
      last
    >
      <button
        aria-controls={summary ? contentId : undefined}
        aria-expanded={summary ? open : undefined}
        className="group flex h-[30px] w-full items-center gap-2 text-left"
        disabled={!summary}
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <span
          className={cn(
            "text-xs font-medium",
            tone === "red" && "text-destructive dark:text-destructive",
            tone === "amber" && "text-warning dark:text-warning"
          )}
        >
          {label}
        </span>
        {summary && (
          <CaretDownIcon
            className={cn(
              "text-muted-foreground/40 group-hover:text-muted-foreground ml-auto size-3 transition-transform",
              open && "rotate-180"
            )}
          />
        )}
      </button>
      <AnimatePresence initial={false}>
        {summary && open && (
          <m.div
            layout
            animate={{ opacity: 1 }}
            className="overflow-hidden"
            exit={{ opacity: 0 }}
            id={contentId}
            initial={{ opacity: 0 }}
            transition={DISCLOSURE_TRANSITION}
          >
            <p
              className={cn(
                "text-muted-foreground max-w-xl pb-1 text-xs leading-relaxed",
                tone === "red" && "font-mono break-words"
              )}
            >
              {summary}
            </p>
          </m.div>
        )}
      </AnimatePresence>
    </RailRow>
  );
};

const OutcomeRow = ({ run }: { run: Run }) => {
  if (
    run.status === "queued" ||
    run.status === "running" ||
    run.status === "cancelling"
  ) {
    return (
      <RailRow
        dot={<span className="ring-border size-1.5 rounded-full ring-1" />}
        last
      >
        <span className="flex h-[30px] items-center gap-2">
          <span className="text-muted-foreground/70 text-xs">
            Result pending
          </span>
        </span>
      </RailRow>
    );
  }

  return <FinishedOutcomeRow key={run._id} run={run} />;
};

export const RunTimeline = ({
  jiraKey,
  run,
  runNumber,
}: {
  jiraKey: string;
  run: Run;
  runNumber: number;
}) => {
  const live =
    run.status === "queued" ||
    run.status === "running" ||
    run.status === "cancelling";

  const now = useTicker(live);
  const queuedFor = (run.startedAt ?? now) - run._creationTime;
  const duration = runDuration(run, now);

  const statusText = (() => {
    if (run.status === "queued") {
      return "Queued" as const;
    }

    if (run.status === "running" || run.status === "cancelling") {
      return `Running${duration ? ` · ${duration}` : ""}`;
    }

    if (run.finishedAt) {
      return `${formatDateTime(run.finishedAt)}${duration ? ` · ${duration}` : ""}`;
    }

    return "" as const;
  })();

  return (
    <MotionConfig reducedMotion="user">
      <section className="bg-card rounded-none border shadow-xs">
        <div className="text-muted-foreground flex items-baseline gap-2 px-4 pt-3 pb-2 text-xs">
          <span className="font-mono">Run #{runNumber}</span>
          <span>·</span>
          <span className="tabular-nums">{statusText}</span>
          {run.harness && (
            <>
              <span>·</span>
              <span className="inline-flex items-center gap-1.5">
                <HarnessIcon className="size-3.5" provider={run.harness} />
                {HARNESS_LABELS[run.harness]}
              </span>
            </>
          )}
          <Link
            className="decoration-border hover:text-foreground ml-auto underline underline-offset-2"
            href={`/triage/${jiraKey}/runs/${run._id}`}
          >
            View run
          </Link>
        </div>
        <div className="px-4 pt-2 pb-3">
          <RailRow
            dot={
              run.status === "queued" ? (
                <Spinner />
              ) : (
                <span className="bg-foreground size-1.5 rounded-full" />
              )
            }
          >
            <div className="flex h-[30px] items-center gap-2">
              <span className="text-xs font-medium">In queue</span>
              <span className="text-muted-foreground/70 ml-auto text-xs tabular-nums">
                {formatDuration(queuedFor)}
              </span>
            </div>
          </RailRow>
          <StageRow
            jiraKey={jiraKey}
            key={`${run._id}-verifier-${run.stages.verifier.status}`}
            now={now}
            run={run}
            stage="verifier"
          />
          <StageRow
            jiraKey={jiraKey}
            key={`${run._id}-triage-${run.stages.triage.status}`}
            now={now}
            run={run}
            stage="triage"
          />
          <OutcomeRow run={run} />
        </div>
      </section>
    </MotionConfig>
  );
};
