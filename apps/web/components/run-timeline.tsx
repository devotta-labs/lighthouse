"use client";

import { CaretDownIcon } from "@phosphor-icons/react";
import type { api } from "@workspace/backend/convex/_generated/api";
import { cn } from "@workspace/ui/lib/utils";
import type { FunctionReturnType } from "convex/server";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import Link from "next/link";
import { useId, useState } from "react";

import {
  formatDateTime,
  runDuration,
  useTicker,
} from "@/components/dashboard-atoms";
import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import { formatDuration } from "@/lib/format-duration";
import { OVERALL_VERDICT_LABELS } from "@/lib/triage/status";

type Dashboard = NonNullable<FunctionReturnType<typeof api.tickets.dashboard>>;
type Run = Dashboard["runs"][number];
type Stage = "verifier" | "triage";

const STAGE_TITLES = {
  triage: "Reproducing ticket",
  verifier: "Checking ticket quality",
} as const;

const DISCLOSURE_TRANSITION = {
  duration: 0.24,
  ease: [0.32, 0.72, 0, 1] as const,
};

function Spinner() {
  return (
    <span className="size-2.5 animate-spin rounded-full border-2 border-muted-foreground/25 border-t-muted-foreground" />
  );
}

function RailDot({ status }: { status: Run["stages"][Stage]["status"] }) {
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
        status === "pending" && "ring-1 ring-border"
      )}
    />
  );
}

function RailRow({
  children,
  dot,
  last = false,
}: {
  children: React.ReactNode;
  dot: React.ReactNode;
  last?: boolean;
}) {
  return (
    <div className="flex gap-3">
      <div className="flex w-2.5 flex-col items-center">
        <div className="flex h-[30px] items-center">{dot}</div>
        {!last && <div className="w-px flex-1 bg-border" />}
      </div>
      <div className="min-w-0 flex-1 pb-2">{children}</div>
    </div>
  );
}

function StageRow({
  jiraKey,
  now,
  run,
  stage,
}: {
  jiraKey: string;
  now: number;
  run: Run;
  stage: Stage;
}) {
  const state = run.stages[stage];
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const duration =
    state.startedAt === undefined
      ? null
      : formatDuration((state.finishedAt ?? now) - state.startedAt);
  const metadata =
    state.status === "skipped"
      ? "Skipped"
      : state.status === "failed"
        ? `Failed${duration ? ` · ${duration}` : ""}`
        : (duration ?? "");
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
            "font-medium text-xs",
            (state.status === "pending" || state.status === "skipped") &&
              "text-muted-foreground"
          )}
        >
          {STAGE_TITLES[stage]}
        </span>
        <span className="ml-auto flex items-center gap-1.5 text-muted-foreground/70 text-xs tabular-nums">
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
          <motion.div
            animate={{ height: "auto", opacity: 1 }}
            className="overflow-hidden"
            exit={{ height: 0, opacity: 0 }}
            id={contentId}
            initial={{ height: 0, opacity: 0 }}
            transition={DISCLOSURE_TRANSITION}
          >
            <div className="pt-1 pb-2 text-xs leading-relaxed">
              <Link
                className="text-muted-foreground underline decoration-border underline-offset-2 hover:text-foreground"
                href={transcriptHref}
              >
                View transcript
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </RailRow>
  );
}

function FinishedOutcomeRow({ run }: { run: Run }) {
  const [open, setOpen] = useState(false);
  const contentId = useId();
  if (
    run.status === "queued" ||
    run.status === "running" ||
    run.status === "cancelling"
  ) {
    return null;
  }
  const gated =
    run.verifierVerdict?.gate === "failed" &&
    run.stages.triage.status === "skipped";
  const label =
    run.status === "failed"
      ? "Something went wrong"
      : gated
        ? "Needs more information"
        : run.result
          ? OVERALL_VERDICT_LABELS[run.result.overallVerdict]
          : "Run finished";
  const summary =
    run.error ?? run.verifierVerdict?.summary ?? run.result?.summary ?? "";
  const tone =
    run.status === "failed"
      ? "red"
      : gated || run.result?.overallVerdict === "needsHuman"
        ? "amber"
        : "plain";

  return (
    <RailRow
      dot={
        <span
          className={cn(
            "size-1.5 rounded-full",
            tone === "red" && "bg-red-600",
            tone === "amber" && "bg-amber-600",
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
            "font-medium text-xs",
            tone === "red" && "text-red-700 dark:text-red-500",
            tone === "amber" && "text-amber-700 dark:text-amber-500"
          )}
        >
          {label}
        </span>
        {summary && (
          <CaretDownIcon
            className={cn(
              "ml-auto size-3 text-muted-foreground/40 transition-transform group-hover:text-muted-foreground",
              open && "rotate-180"
            )}
          />
        )}
      </button>
      <AnimatePresence initial={false}>
        {summary && open && (
          <motion.div
            animate={{ height: "auto", opacity: 1 }}
            className="overflow-hidden"
            exit={{ height: 0, opacity: 0 }}
            id={contentId}
            initial={{ height: 0, opacity: 0 }}
            transition={DISCLOSURE_TRANSITION}
          >
            <p
              className={cn(
                "max-w-xl pb-1 text-muted-foreground text-xs leading-relaxed",
                tone === "red" && "break-words font-mono"
              )}
            >
              {summary}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </RailRow>
  );
}

function OutcomeRow({ run }: { run: Run }) {
  if (
    run.status === "queued" ||
    run.status === "running" ||
    run.status === "cancelling"
  ) {
    return (
      <RailRow
        dot={<span className="size-1.5 rounded-full ring-1 ring-border" />}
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
}

export function RunTimeline({
  jiraKey,
  run,
  runNumber,
}: {
  jiraKey: string;
  run: Run;
  runNumber: number;
}) {
  const live =
    run.status === "queued" ||
    run.status === "running" ||
    run.status === "cancelling";
  const now = useTicker(live);
  const queuedFor = (run.startedAt ?? now) - run._creationTime;
  const duration = runDuration(run, now);
  const statusText =
    run.status === "queued"
      ? "Queued"
      : run.status === "running" || run.status === "cancelling"
        ? `Running${duration ? ` · ${duration}` : ""}`
        : run.finishedAt
          ? `${formatDateTime(run.finishedAt)}${duration ? ` · ${duration}` : ""}`
          : "";

  return (
    <MotionConfig reducedMotion="user">
      <section className="rounded-none border bg-card shadow-xs">
        <div className="flex items-baseline gap-2 px-4 pt-3 pb-2 text-muted-foreground text-xs">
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
            className="ml-auto underline decoration-border underline-offset-2 hover:text-foreground"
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
                <span className="size-1.5 rounded-full bg-foreground" />
              )
            }
          >
            <div className="flex h-[30px] items-center gap-2">
              <span className="font-medium text-xs">In queue</span>
              <span className="ml-auto text-muted-foreground/70 text-xs tabular-nums">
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
}
