"use client";

import {
  ArrowCounterClockwiseIcon,
  ArrowSquareOutIcon,
  CaretDownIcon,
  CaretRightIcon,
  FileIcon,
  ListMagnifyingGlassIcon,
  MegaphoneIcon,
  PlayIcon,
} from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import Link from "next/link";
import { useState } from "react";

import {
  FEEDBACK_CATEGORY_LABELS,
  formatDate,
  formatDateTime,
  RunStatusPill,
  runDuration,
  useTicker,
  VerdictDot,
} from "@/components/dashboard-prototype/atoms";
import {
  type DashboardData,
  type DashboardRun,
  type JiraMeta,
  latestFinishedRun,
} from "@/components/dashboard-prototype/dashboard-data";
import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import {
  CHECK_VERDICT_LABELS,
  OVERALL_VERDICT_LABELS,
  TICKET_STATUS_LABELS,
  VERDICT_TEXT_STYLES,
} from "@/lib/triage/status";

function HeaderBand({
  data,
  jiraMeta,
}: {
  data: DashboardData;
  jiraMeta: JiraMeta | undefined;
}) {
  const latest = data.runs.at(0);
  const isLive =
    latest !== undefined &&
    (latest.status === "queued" ||
      latest.status === "running" ||
      latest.status === "cancelling");
  return (
    <div className="border-b px-6 py-4">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-muted-foreground text-xs">
              {data.ticket.jiraKey}
            </span>
            <span className="flex items-center gap-1.5 text-xs">
              <span className="size-1.5 rounded-full bg-foreground/70" />
              {TICKET_STATUS_LABELS[data.ticket.status]}
            </span>
          </div>
          <h1 className="mt-1 font-semibold text-base leading-snug">
            {data.ticket.summary}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-xs">
            <span>{data.ticket.issueType ?? "—"}</span>
            <span aria-hidden="true">·</span>
            <span>{jiraMeta?.reporter ?? "…"}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {jiraMeta ? formatDate(jiraMeta.createdAt) : "…"}
            </span>
            {jiraMeta && jiraMeta.affectedVersions.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  affects {jiraMeta.affectedVersions.join(", ")}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {isLive ? (
            <Button size="sm" variant="destructive">
              Cancel run
            </Button>
          ) : (
            <Button size="sm">
              {data.runs.length > 0 ? (
                <ArrowCounterClockwiseIcon />
              ) : (
                <PlayIcon />
              )}
              {data.runs.length > 0 ? "Re-run" : "Start triage"}
              <CaretDownIcon className="text-primary-foreground/60" />
            </Button>
          )}
          <Button
            nativeButton={false}
            render={
              <a
                href={data.ticket.jiraUrl}
                rel="noopener noreferrer"
                target="_blank"
              />
            }
            size="sm"
            variant="outline"
          >
            <ArrowSquareOutIcon />
            Jira
          </Button>
        </div>
      </div>
    </div>
  );
}

function VerdictBand({ run, stale }: { run: DashboardRun; stale: boolean }) {
  const now = useTicker(false);
  const result = run.result;
  if (!result) {
    return null;
  }
  return (
    <div className="border-b px-6 py-4">
      <div className="flex items-center gap-3">
        <VerdictDot className="size-2.5" verdict={result.overallVerdict} />
        <span
          className={cn(
            "font-semibold text-lg",
            VERDICT_TEXT_STYLES[result.overallVerdict]
          )}
        >
          {OVERALL_VERDICT_LABELS[result.overallVerdict]}
        </span>
        {stale && (
          <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-[10px] text-muted-foreground">
            previous run
          </span>
        )}
        <span className="ml-auto text-muted-foreground text-xs tabular-nums">
          {run.finishedAt ? formatDateTime(run.finishedAt) : null}
          {runDuration(run, now) ? ` · ${runDuration(run, now)}` : null}
          {run.harness ? ` · ${HARNESS_LABELS[run.harness]}` : null}
        </span>
        <Button
          nativeButton={false}
          render={<Link href={`/triage/runs/${run._id}`} />}
          size="xs"
          variant="ghost"
        >
          <ListMagnifyingGlassIcon />
          Transcript
        </Button>
      </div>
      <p className="mt-2 max-w-4xl break-words text-muted-foreground text-sm leading-relaxed">
        {result.summary}
      </p>
    </div>
  );
}

function LiveBand({ run }: { run: DashboardRun }) {
  const now = useTicker(true);
  return (
    <div className="border-b bg-blue-500/5 px-6 py-3.5">
      <div className="flex items-center gap-3">
        <RunStatusPill status={run.status} />
        {run.harness && (
          <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
            <HarnessIcon className="size-3.5" provider={run.harness} />
            {HARNESS_LABELS[run.harness]}
          </span>
        )}
        <span className="font-medium text-xs tabular-nums">
          {runDuration(run, now) ?? "Waiting to start"}
        </span>
        <Button
          className="ml-auto"
          nativeButton={false}
          render={<Link href={`/triage/runs/${run._id}`} />}
          size="xs"
        >
          Follow live
        </Button>
      </div>
    </div>
  );
}

function FailedBand({ run }: { run: DashboardRun }) {
  return (
    <div className="border-b bg-red-500/5 px-6 py-3.5">
      <div className="flex items-center gap-3">
        <RunStatusPill status="failed" />
        <span className="text-muted-foreground text-xs tabular-nums">
          {run.finishedAt ? formatDateTime(run.finishedAt) : null}
        </span>
        <Button className="ml-auto" size="xs">
          <ArrowCounterClockwiseIcon />
          Re-run
        </Button>
      </div>
      <p className="mt-2 max-w-4xl break-words font-mono text-red-600 text-xs leading-relaxed dark:text-red-500">
        {run.error ?? "The run failed without reporting an error."}
      </p>
    </div>
  );
}

function MatrixBand({ run, stale }: { run: DashboardRun; stale: boolean }) {
  const checks = run.result?.checks ?? [];
  return (
    <div className="border-b">
      <div className="flex items-center px-6 pt-3.5 pb-1">
        <span className="font-medium text-muted-foreground text-xs">
          Reproduction status
        </span>
        {stale && (
          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 font-medium text-[10px] text-muted-foreground">
            previous run
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
        {checks.map((check) => (
          <MatrixColumn check={check} key={check.dhis2Version} />
        ))}
      </div>
    </div>
  );
}

function MatrixColumn({
  check,
}: {
  check: NonNullable<DashboardRun["result"]>["checks"][number];
}) {
  const [open, setOpen] = useState(false);
  return (
    <button
      className="px-6 py-3.5 text-left transition-colors hover:bg-muted/30"
      onClick={() => setOpen((value) => !value)}
      type="button"
    >
      <div className="flex items-center gap-2">
        <span className="font-medium font-mono text-sm">
          {check.dhis2Version}
        </span>
        <span
          className={cn(
            "ml-auto flex items-center gap-1.5 font-medium text-xs",
            VERDICT_TEXT_STYLES[check.verdict]
          )}
        >
          <VerdictDot verdict={check.verdict} />
          {CHECK_VERDICT_LABELS[check.verdict]}
        </span>
      </div>
      {check.apps.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {check.apps.map((app) => (
            <span
              className="rounded-md bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
              key={`${app.id}@${app.version}`}
            >
              {app.id}@{app.version}
            </span>
          ))}
        </div>
      )}
      {open && check.details.trim().length > 0 && (
        <p className="mt-2 whitespace-pre-wrap break-words text-muted-foreground text-xs leading-relaxed">
          {check.details}
        </p>
      )}
    </button>
  );
}

function LedgerRow({
  run,
  index,
  total,
  previous,
}: {
  run: DashboardRun;
  index: number;
  total: number;
  previous: DashboardRun | undefined;
}) {
  const [open, setOpen] = useState(false);
  const now = useTicker(run.status === "running");
  const drift =
    run.result &&
    previous?.result &&
    run.result.overallVerdict !== previous.result.overallVerdict;
  return (
    <div className="border-t first:border-t-0">
      <button
        className="flex w-full items-center gap-3 px-6 py-2.5 text-left transition-colors hover:bg-muted/30"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <CaretRightIcon
          className={cn(
            "size-3 shrink-0 text-muted-foreground/60 transition-transform",
            open && "rotate-90"
          )}
        />
        <span className="w-7 font-mono text-muted-foreground text-xs tabular-nums">
          #{total - index}
        </span>
        {run.result ? (
          <span
            className={cn(
              "flex w-40 items-center gap-1.5 font-medium text-xs",
              VERDICT_TEXT_STYLES[run.result.overallVerdict]
            )}
          >
            <VerdictDot verdict={run.result.overallVerdict} />
            {OVERALL_VERDICT_LABELS[run.result.overallVerdict]}
          </span>
        ) : (
          <RunStatusPill status={run.status} />
        )}
        {drift && (
          <span className="rounded-full bg-amber-500/10 px-2 py-0.5 font-medium text-[10px] text-amber-600 dark:text-amber-500">
            verdict changed
          </span>
        )}
        <span className="ml-auto flex items-center gap-1.5 text-muted-foreground text-xs">
          {run.harness && (
            <>
              <HarnessIcon className="size-3.5" provider={run.harness} />
              {HARNESS_LABELS[run.harness]}
            </>
          )}
        </span>
        <span className="w-16 text-right text-muted-foreground text-xs tabular-nums">
          {runDuration(run, now) ?? "—"}
        </span>
        <span className="hidden w-28 text-right text-muted-foreground text-xs tabular-nums md:block">
          {formatDateTime(run.startedAt ?? run._creationTime)}
        </span>
      </button>
      {open && (
        <div className="space-y-3 border-t bg-muted/20 px-6 py-4 pl-[52px]">
          {run.error && (
            <p className="break-words font-mono text-red-600 text-xs leading-relaxed dark:text-red-500">
              {run.error}
            </p>
          )}
          {run.result && (
            <p className="max-w-4xl break-words text-muted-foreground text-xs leading-relaxed">
              {run.result.summary}
            </p>
          )}
          {run.result && (
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {run.result.checks.map((check) => (
                <span
                  className="flex items-center gap-1.5 text-xs"
                  key={check.dhis2Version}
                >
                  <VerdictDot verdict={check.verdict} />
                  <span className="font-mono">{check.dhis2Version}</span>
                </span>
              ))}
            </div>
          )}
          {run.artifacts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {run.artifacts.map((artifact) =>
                artifact.url === null ? null : artifact.fileType.startsWith(
                    "image/"
                  ) ? (
                  <a
                    className="group w-36"
                    href={artifact.url}
                    key={artifact._id}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <img
                      alt={artifact.displayName}
                      className="h-20 w-full rounded-md border bg-muted object-cover transition-opacity group-hover:opacity-90"
                      src={artifact.url}
                    />
                    <span className="mt-1 block truncate text-muted-foreground text-xs">
                      {artifact.displayName}
                    </span>
                  </a>
                ) : (
                  <a
                    className="flex items-center gap-2 rounded-md border bg-card px-2.5 py-1.5 text-xs transition-colors hover:bg-muted/40"
                    download={artifact.fileName}
                    href={artifact.url}
                    key={artifact._id}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="max-w-48 truncate">
                      {artifact.displayName}
                    </span>
                  </a>
                )
              )}
            </div>
          )}
          {run.feedback.map((entry) => (
            <div className="flex items-start gap-2" key={entry._id}>
              <MegaphoneIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <div className="text-xs leading-snug">
                  <span className="mr-1.5 rounded-full bg-muted px-1.5 py-px font-medium text-[10px] text-muted-foreground uppercase tracking-wide">
                    {FEEDBACK_CATEGORY_LABELS[entry.category]}
                  </span>
                  {entry.summary}
                </div>
              </div>
            </div>
          ))}
          <div>
            <Button
              nativeButton={false}
              render={<Link href={`/triage/runs/${run._id}`} />}
              size="xs"
              variant="outline"
            >
              <ListMagnifyingGlassIcon />
              View transcript
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function FeedbackBand({ runs }: { runs: DashboardRun[] }) {
  const entries = runs.flatMap((run) => run.feedback);
  const [openId, setOpenId] = useState<string | null>(null);
  if (entries.length === 0) {
    return null;
  }
  return (
    <div className="border-b">
      <div className="px-6 pt-3.5 pb-1 font-medium text-muted-foreground text-xs">
        Harness feedback
      </div>
      {entries.map((entry) => (
        <div className="border-t first:border-t-0" key={entry._id}>
          <button
            className="flex w-full items-start gap-2.5 px-6 py-2.5 text-left transition-colors hover:bg-muted/30"
            onClick={() =>
              setOpenId((value) => (value === entry._id ? null : entry._id))
            }
            type="button"
          >
            <MegaphoneIcon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 text-xs leading-snug">
              {entry.summary}
            </span>
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 font-medium text-[10px] text-muted-foreground uppercase tracking-wide">
              {FEEDBACK_CATEGORY_LABELS[entry.category]}
            </span>
          </button>
          {openId === entry._id && (
            <p className="whitespace-pre-wrap break-words px-6 pb-4 pl-[46px] text-muted-foreground text-xs leading-relaxed">
              {entry.detail}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

export function VariantC({
  data,
  jiraMeta,
}: {
  data: DashboardData;
  jiraMeta: JiraMeta | undefined;
}) {
  const latest = data.runs.at(0);
  const finished = latestFinishedRun(data.runs);
  const isLive =
    latest !== undefined &&
    (latest.status === "queued" ||
      latest.status === "running" ||
      latest.status === "cancelling");
  const isFailed = latest?.status === "failed";

  return (
    <div className="h-full overflow-y-auto pb-24">
      <HeaderBand data={data} jiraMeta={jiraMeta} />
      {latest === undefined && (
        <div className="flex flex-col items-center border-b px-6 py-14 text-center">
          <p className="font-medium text-sm">No triage runs yet</p>
          <p className="mt-1 max-w-sm text-muted-foreground text-xs leading-relaxed">
            Start a run to have an agent attempt to reproduce this ticket across
            DHIS2 versions.
          </p>
        </div>
      )}
      {isLive && latest && <LiveBand run={latest} />}
      {isFailed && latest && <FailedBand run={latest} />}
      {finished && <VerdictBand run={finished} stale={isLive || isFailed} />}
      {finished && <MatrixBand run={finished} stale={isLive || isFailed} />}
      {data.runs.length > 0 && (
        <div className="border-b">
          <div className="px-6 pt-3.5 pb-1 font-medium text-muted-foreground text-xs">
            Runs
          </div>
          {data.runs.map((run, index) => (
            <LedgerRow
              index={index}
              key={run._id}
              previous={data.runs.at(index + 1)}
              run={run}
              total={data.runs.length}
            />
          ))}
        </div>
      )}
      <FeedbackBand runs={data.runs} />
    </div>
  );
}
