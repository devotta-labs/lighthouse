"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import {
  ArrowCounterClockwiseIcon,
  CaretRightIcon,
  ClockIcon,
  GlobeIcon,
  PlayIcon,
  ToolboxIcon,
} from "@phosphor-icons/react";
import type { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import type { Preloaded } from "convex/react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useId, useState } from "react";

import { CollapsibleReportCard } from "@/components/collapsible-report-card";
import { formatDateTime, useTicker } from "@/components/dashboard-atoms";
import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import {
  firstAvailableHarness,
  type HarnessAvailability,
} from "@/components/harness-picker";
import { RerunDialog, type RerunRequest } from "@/components/rerun-dialog";
import { RunNotFound } from "@/components/run-not-found";
import { RunResultCard } from "@/components/run-result-card";
import { formatDuration } from "@/lib/format-duration";
import {
  type RelatedItem,
  relatedItemCategory,
  relatedItemGroups,
} from "@/lib/triage/related-items";
import {
  RUN_STATUS_LABELS,
  RUN_STATUS_STYLES,
  STAGE_DOT_STYLES,
  STAGE_TITLES,
} from "@/lib/triage/status";

function Card({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card shadow-xs">
      {children}
    </section>
  );
}

const CONFIDENCE_STYLES = {
  high: "bg-amber-500/10 text-amber-700 dark:text-amber-500",
  low: "bg-muted text-muted-foreground/70",
  medium: "bg-muted text-muted-foreground",
} as const;

const CATEGORY_STYLES = {
  A: "bg-amber-500/10 text-amber-700 dark:text-amber-500",
  B: "bg-muted text-foreground",
  C: "bg-muted text-foreground",
} as const;

const SOURCE_LABELS = {
  community: "Community post",
  jira: "Jira issue",
  other: "source",
} as const;

const CATEGORY_TOOLTIP_DELAY_MS = 1500;

const DISCLOSURE_TRANSITION = {
  duration: 0.24,
  ease: [0.32, 0.72, 0, 1] as const,
};

const JIRA_KEY_FROM_URL = /\/browse\/([A-Z][A-Z0-9]+-\d+)(?:[/?#]|$)/;

function relatedItemDisplayTitle({
  source,
  title,
  url,
}: {
  source: "community" | "jira" | "other";
  title: string;
  url: string;
}) {
  if (source !== "jira") {
    return title;
  }
  const jiraKey = url.match(JIRA_KEY_FROM_URL)?.[1];
  return jiraKey && !title.startsWith(jiraKey) ? `${jiraKey}: ${title}` : title;
}

function RelatedItemDisclosure({ item }: { item: RelatedItem }) {
  const { rationale, snippet, source, title, url } = item;
  const category = relatedItemCategory(item);
  const badge = "grade" in item ? item.grade : item.confidence;
  const badgeStyle =
    "grade" in item
      ? CATEGORY_STYLES[item.grade]
      : CONFIDENCE_STYLES[item.confidence];
  const badgeClassName = cn(
    "inline-flex h-4 shrink-0 items-center rounded-full px-1.5 font-medium text-[9px] capitalize leading-none",
    badgeStyle
  );
  const [open, setOpen] = useState(false);
  const contentId = useId();
  const displayTitle = relatedItemDisplayTitle({ source, title, url });

  const trigger = (
    <button
      aria-controls={contentId}
      aria-expanded={open}
      className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => setOpen((current) => !current)}
      type="button"
    >
      <span className="min-w-0 flex-1 truncate text-xs" title={displayTitle}>
        {displayTitle}
      </span>
      <span
        aria-hidden={category ? true : undefined}
        className={cn(badgeClassName, category && "invisible")}
      >
        {badge}
      </span>
      <motion.span
        animate={{ rotate: open ? 90 : 0 }}
        className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground"
        initial={false}
        transition={DISCLOSURE_TRANSITION}
      >
        <CaretRightIcon className="size-3.5" />
      </motion.span>
    </button>
  );

  return (
    <motion.div layout="position" transition={DISCLOSURE_TRANSITION}>
      <div className="relative -mx-2">
        {trigger}
        {category && (
          <TooltipProvider delay={CATEGORY_TOOLTIP_DELAY_MS} timeout={0}>
            <Tooltip>
              <TooltipTrigger
                aria-label={`Category ${category.grade}: ${category.label}`}
                className={cn(
                  badgeClassName,
                  "absolute top-2 right-7.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                )}
              >
                {category.grade}
              </TooltipTrigger>
              <TooltipContent>
                <span>
                  <strong>
                    {category.grade} · {category.label}.
                  </strong>{" "}
                  {category.criteria}
                </span>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            animate={{ height: "auto", opacity: 1 }}
            className="overflow-hidden"
            exit={{ height: 0, opacity: 0 }}
            id={contentId}
            initial={{ height: 0, opacity: 0 }}
            transition={DISCLOSURE_TRANSITION}
          >
            <div className="space-y-1.5 pt-1 pb-2 pl-0.5">
              <p className="text-muted-foreground text-xs leading-relaxed">
                {rationale}
              </p>
              {"missingEvidence" in item && (
                <p className="text-muted-foreground text-xs leading-relaxed">
                  <span className="font-medium">Missing evidence:</span>{" "}
                  {item.missingEvidence}
                </p>
              )}
              {"conflictingEvidence" in item && (
                <p className="text-muted-foreground text-xs leading-relaxed">
                  <span className="font-medium">Conflicting evidence:</span>{" "}
                  {item.conflictingEvidence}
                </p>
              )}
              {snippet && (
                <p className="border-l-2 pl-2 text-muted-foreground/70 text-xs italic">
                  {snippet}
                </p>
              )}
              <a
                className="inline-block text-muted-foreground text-xs underline decoration-border underline-offset-2 transition-colors hover:text-foreground"
                href={url}
                rel="noopener noreferrer"
                target="_blank"
              >
                Open {SOURCE_LABELS[source]}
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function QuietLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      className="text-muted-foreground text-xs underline decoration-border underline-offset-2 transition-colors hover:text-foreground"
      href={href}
    >
      {children}
    </Link>
  );
}

export function RunDashboard({
  harnessAvailability,
  jiraKey,
  preloadedRun,
  runId,
}: {
  harnessAvailability: HarnessAvailability;
  jiraKey: string;
  preloadedRun: Preloaded<typeof api.runs.watch>;
  runId: string;
}) {
  const data = usePreloadedAuthQuery(preloadedRun);
  const [rerunRequest, setRerunRequest] = useState<RerunRequest | null>(null);
  const run = data?.run;
  const live = run?.status === "queued" || run?.status === "running";
  const now = useTicker(live);

  if (!(data && run)) {
    return <RunNotFound dashboardHref={`/triage/${jiraKey}`} />;
  }

  const stageHref = (stage: "verifier" | "triage") =>
    `/triage/${jiraKey}/runs/${runId}/${stage}`;
  const elapsed =
    run.startedAt === undefined
      ? null
      : (run.finishedAt ?? now) - run.startedAt;
  const gated =
    run.verifierVerdict?.gate === "failed" &&
    run.stages.triage.status === "skipped";
  const referenceGroups = relatedItemGroups(run.verifierVerdict);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-6 py-6">
        <header className="mb-4 flex flex-wrap items-center gap-3">
          <h1 className="font-semibold text-lg">Run #{data.runNumber}</h1>
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-medium text-xs",
              RUN_STATUS_STYLES[run.status]
            )}
          >
            {RUN_STATUS_LABELS[run.status]}
          </span>
          {run.harness &&
            (run.status === "succeeded" || run.status === "failed") && (
              <Button
                className="ml-auto"
                onClick={() => setRerunRequest({ skipVerifier: false })}
                size="sm"
                variant="outline"
              >
                <ArrowCounterClockwiseIcon />
                Rerun
              </Button>
            )}
        </header>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 space-y-4">
            <CollapsibleReportCard title="Quality check">
              {run.stages.verifier.status === "pending" && (
                <p className="px-4 pb-4 text-muted-foreground text-xs">
                  Starts once a worker picks up the run.
                </p>
              )}
              {run.stages.verifier.status === "running" && (
                <p className="px-4 pb-4 text-muted-foreground text-xs">
                  Reading the ticket, searching for related items and context…
                </p>
              )}
              {run.stages.verifier.status === "skipped" && (
                <p className="px-4 pb-4 text-muted-foreground text-xs">
                  This rerun went straight to reproduction, so there is no
                  verdict.
                </p>
              )}
              {run.stages.verifier.status === "failed" && (
                <p className="break-words px-4 pb-4 font-mono text-red-700 text-xs dark:text-red-500">
                  {run.stages.verifier.error ?? "The verifier failed."}
                </p>
              )}
              {run.verifierVerdict && (
                <div className="space-y-2 px-4 pb-3">
                  <p
                    className={cn(
                      "font-medium text-sm",
                      gated && "text-amber-700 dark:text-amber-500"
                    )}
                  >
                    {run.verifierVerdict.summary}
                  </p>
                  <p className="text-muted-foreground text-xs leading-relaxed">
                    {run.verifierVerdict.rationale}
                  </p>
                  {gated && run.harness && (
                    <Button
                      onClick={() => setRerunRequest({ skipVerifier: true })}
                      size="sm"
                    >
                      Triage anyway
                    </Button>
                  )}
                </div>
              )}
            </CollapsibleReportCard>

            {run.result ? (
              <RunResultCard result={run.result} runId={run._id} />
            ) : run.stages.triage.status === "skipped" ? null : (
              <Card>
                <header className="px-4 pt-3.5 pb-3 text-muted-foreground text-xs">
                  Triage result
                </header>
                <p
                  className={cn(
                    "px-4 pb-4 text-xs",
                    run.stages.triage.status === "failed"
                      ? "font-mono text-red-700 dark:text-red-500"
                      : "text-muted-foreground"
                  )}
                >
                  {run.stages.triage.status === "running" &&
                    "Trying to reproduce the ticket across DHIS2 versions…"}
                  {run.stages.triage.status === "pending" &&
                    "Starts once the quality check passes."}
                  {run.stages.triage.status === "failed" &&
                    (run.stages.triage.error ?? "The triage stage failed.")}
                </p>
              </Card>
            )}
          </div>

          <aside className="space-y-4">
            <Card>
              <div className="space-y-2 px-3 py-2.5 text-xs">
                {run.harness && (
                  <div className="flex items-center gap-2">
                    <ToolboxIcon className="size-3.5 text-muted-foreground" />
                    <span className="text-muted-foreground">Harness</span>
                    <span className="ml-auto inline-flex items-center gap-1.5 font-medium">
                      <HarnessIcon
                        className="size-3.5"
                        provider={run.harness}
                      />
                      {HARNESS_LABELS[run.harness]}
                    </span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <ClockIcon className="size-3.5 text-muted-foreground" />
                  <span className="text-muted-foreground">
                    {run.finishedAt ? "Duration" : "Elapsed"}
                  </span>
                  <span className="ml-auto font-medium tabular-nums">
                    {elapsed === null ? "—" : formatDuration(elapsed)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <PlayIcon className="size-3.5 text-muted-foreground" />
                  <span className="text-muted-foreground">Started at</span>
                  <span className="ml-auto font-medium">
                    {run.startedAt ? formatDateTime(run.startedAt) : "—"}
                  </span>
                </div>
              </div>
              <div className="space-y-2 border-t px-3 py-2.5 text-xs">
                <p className="text-muted-foreground">Stages</p>
                {(["verifier", "triage"] as const).map((stage) => (
                  <div className="flex items-center gap-2" key={stage}>
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        STAGE_DOT_STYLES[run.stages[stage].status]
                      )}
                    />
                    <QuietLink href={stageHref(stage)}>
                      {STAGE_TITLES[stage]}
                    </QuietLink>
                    <span className="ml-auto text-muted-foreground/70 capitalize">
                      {run.stages[stage].status}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
            {referenceGroups.map((group) => (
              <CollapsibleReportCard key={group.relation} title={group.title}>
                <div className="divide-y px-3 pb-2">
                  {group.items.map((item) => (
                    <RelatedItemDisclosure item={item} key={item.url} />
                  ))}
                </div>
              </CollapsibleReportCard>
            ))}
            {run.verifierVerdict?.sources.length ? (
              <CollapsibleReportCard title="Sources">
                <div className="space-y-1.5 px-3 pb-2.5">
                  {run.verifierVerdict.sources.map((source) => (
                    <p className="min-w-0 text-xs" key={source.url}>
                      <a
                        className="flex min-w-0 items-center gap-1.5 underline decoration-border underline-offset-2"
                        href={source.url}
                        rel="noopener noreferrer"
                        target="_blank"
                        title={source.title}
                      >
                        <GlobeIcon className="size-3 shrink-0 text-muted-foreground" />
                        <span className="truncate">{source.title}</span>
                      </a>
                    </p>
                  ))}
                </div>
              </CollapsibleReportCard>
            ) : null}
          </aside>
        </div>
      </div>
      {run.harness && (
        <RerunDialog
          defaultHarness={
            run.harness && harnessAvailability[run.harness]
              ? run.harness
              : firstAvailableHarness(harnessAvailability)
          }
          harnessAvailability={harnessAvailability}
          jiraKey={jiraKey}
          onClose={() => setRerunRequest(null)}
          request={rerunRequest}
        />
      )}
    </div>
  );
}
