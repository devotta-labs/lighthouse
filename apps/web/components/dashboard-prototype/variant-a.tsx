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
  TrendDownIcon,
  TrendUpIcon,
} from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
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

function Card({
  title,
  children,
  action,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-none border bg-card shadow-xs", className)}>
      {title && (
        <header className="flex items-center px-4 pt-3 pb-2">
          <h2 className="font-medium text-muted-foreground text-xs">{title}</h2>
          {action && <div className="ml-auto">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

function ResultBlock({
  run,
  label,
  muted,
}: {
  run: DashboardRun;
  label: string;
  muted?: boolean;
}) {
  const now = useTicker(false);
  const result = run.result;
  if (!result) {
    return null;
  }
  return (
    <Card className={cn(muted && "bg-muted/30")}>
      <div className="px-4 pt-3.5 pb-4">
        <div className="flex items-center gap-2 text-muted-foreground text-xs">
          {label}
          <span className="ml-auto tabular-nums">
            {run.finishedAt ? formatDateTime(run.finishedAt) : null}
            {runDuration(run, now) ? ` · ${runDuration(run, now)}` : null}
          </span>
        </div>
        <h2
          className={cn(
            "mt-2 flex items-center gap-2 font-semibold text-base",
            VERDICT_TEXT_STYLES[result.overallVerdict]
          )}
        >
          <VerdictDot verdict={result.overallVerdict} />
          {OVERALL_VERDICT_LABELS[result.overallVerdict]}
        </h2>
        <p className="mt-2 break-words text-muted-foreground text-sm leading-relaxed">
          {result.summary}
        </p>
      </div>
    </Card>
  );
}

function LiveBlock({ run }: { run: DashboardRun }) {
  const now = useTicker(true);
  return (
    <Card>
      <div className="px-4 pt-3.5 pb-4">
        <div className="flex items-center gap-2.5">
          <RunStatusPill status={run.status} />
          {run.harness && (
            <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
              <HarnessIcon className="size-3.5" provider={run.harness} />
              {HARNESS_LABELS[run.harness]}
            </span>
          )}
          <span className="ml-auto font-medium text-xs tabular-nums">
            {runDuration(run, now) ?? "Waiting to start"}
          </span>
        </div>
        <p className="mt-2.5 text-muted-foreground text-sm">
          The agent is working on this ticket. Follow along in the live
          transcript.
        </p>
      </div>
    </Card>
  );
}

function FailedBlock({ run }: { run: DashboardRun }) {
  return (
    <Card className="border-red-500/30">
      <div className="px-4 pt-3.5 pb-4">
        <div className="flex items-center gap-2.5">
          <RunStatusPill status="failed" />
          {run.harness && (
            <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
              <HarnessIcon className="size-3.5" provider={run.harness} />
              {HARNESS_LABELS[run.harness]}
            </span>
          )}
          <span className="ml-auto text-muted-foreground text-xs tabular-nums">
            {run.finishedAt ? formatDateTime(run.finishedAt) : null}
          </span>
        </div>
        <p className="mt-2.5 break-words font-mono text-red-600 text-xs leading-relaxed dark:text-red-500">
          {run.error ?? "The run failed without reporting an error."}
        </p>
      </div>
    </Card>
  );
}

function EmptyBlock() {
  return (
    <Card>
      <div className="flex flex-col items-center px-4 py-10 text-center">
        <p className="font-medium text-sm">No triage runs yet</p>
        <p className="mt-1 max-w-sm text-muted-foreground text-xs leading-relaxed">
          Start a run from the actions panel to have an agent attempt to
          reproduce this ticket across DHIS2 versions.
        </p>
      </div>
    </Card>
  );
}

function MatrixCard({ run, stale }: { run: DashboardRun; stale: boolean }) {
  const checks = run.result?.checks ?? [];
  return (
    <Card
      action={
        stale ? (
          <span className="text-muted-foreground text-xs">
            from previous run
            {run.finishedAt ? ` · ${formatDateTime(run.finishedAt)}` : null}
          </span>
        ) : undefined
      }
      title="Reproduction status"
    >
      <div className="pb-1">
        {checks.map((check) => (
          <MatrixRow check={check} key={check.dhis2Version} />
        ))}
      </div>
    </Card>
  );
}

function MatrixRow({
  check,
}: {
  check: NonNullable<DashboardRun["result"]>["checks"][number];
}) {
  const [open, setOpen] = useState(false);
  const hasDetails = check.details.trim().length > 0 || check.apps.length > 0;
  return (
    <div className="border-t">
      <button
        className={cn(
          "flex w-full items-center gap-2.5 px-4 py-2.5 text-left",
          hasDetails && "transition-colors hover:bg-muted/40"
        )}
        disabled={!hasDetails}
        onClick={() => hasDetails && setOpen((value) => !value)}
        type="button"
      >
        <CaretRightIcon
          className={cn(
            "size-3 shrink-0 text-muted-foreground/60 transition-transform",
            open && "rotate-90",
            !hasDetails && "invisible"
          )}
        />
        <span className="font-mono text-xs">{check.dhis2Version}</span>
        <span className="hidden gap-1 truncate sm:flex">
          {check.apps.map((app) => (
            <span
              className="rounded-md bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
              key={`${app.id}@${app.version}`}
            >
              {app.id}@{app.version}
            </span>
          ))}
        </span>
        <span
          className={cn(
            "ml-auto flex shrink-0 items-center gap-1.5 font-medium text-xs",
            VERDICT_TEXT_STYLES[check.verdict]
          )}
        >
          <VerdictDot verdict={check.verdict} />
          {CHECK_VERDICT_LABELS[check.verdict]}
        </span>
      </button>
      {open && (
        <p className="whitespace-pre-wrap break-words px-4 pb-3 pl-[38px] text-muted-foreground text-xs leading-relaxed">
          {check.details}
        </p>
      )}
    </div>
  );
}

function RunsCard({ runs }: { runs: DashboardRun[] }) {
  const now = useTicker(runs.some((run) => run.status === "running"));
  const total = runs.length;
  return (
    <Card title="Runs">
      <div className="pb-1">
        {runs.map((run, index) => {
          const previous = runs.at(index + 1);
          const drift =
            run.result &&
            previous?.result &&
            run.result.overallVerdict !== previous.result.overallVerdict;
          return (
            <Link
              className="flex items-center gap-2.5 border-t px-4 py-2.5 transition-colors hover:bg-muted/40"
              href={`/triage/runs/${run._id}`}
              key={run._id}
            >
              <span className="w-7 font-mono text-muted-foreground text-xs tabular-nums">
                #{total - index}
              </span>
              {run.result ? (
                <span
                  className={cn(
                    "flex w-36 items-center gap-1.5 font-medium text-xs",
                    VERDICT_TEXT_STYLES[run.result.overallVerdict]
                  )}
                >
                  <VerdictDot verdict={run.result.overallVerdict} />
                  {OVERALL_VERDICT_LABELS[run.result.overallVerdict]}
                </span>
              ) : (
                <RunStatusPill className="w-fit" status={run.status} />
              )}
              {drift && previous?.result && (
                <span className="flex items-center gap-1 text-amber-600 text-xs dark:text-amber-500">
                  {run.result?.overallVerdict === "reproduced" ? (
                    <TrendUpIcon className="size-3.5" />
                  ) : (
                    <TrendDownIcon className="size-3.5" />
                  )}
                  changed
                </span>
              )}
              {run.harness && (
                <span className="ml-auto flex items-center gap-1.5 text-muted-foreground text-xs">
                  <HarnessIcon className="size-3.5" provider={run.harness} />
                  {HARNESS_LABELS[run.harness]}
                </span>
              )}
              <span
                className={cn(
                  "text-muted-foreground text-xs tabular-nums",
                  !run.harness && "ml-auto"
                )}
              >
                {runDuration(run, now) ?? "—"}
              </span>
              <span className="hidden w-28 text-right text-muted-foreground text-xs tabular-nums sm:block">
                {formatDateTime(run.startedAt ?? run._creationTime)}
              </span>
              <CaretRightIcon className="size-3 shrink-0 text-muted-foreground/60" />
            </Link>
          );
        })}
      </div>
    </Card>
  );
}

function ActionsCard({ data }: { data: DashboardData }) {
  const latest = data.runs.at(0);
  const isLive =
    latest !== undefined &&
    (latest.status === "queued" ||
      latest.status === "running" ||
      latest.status === "cancelling");
  return (
    <Card title="Actions">
      <div className="space-y-2 px-4 pb-4">
        {isLive ? (
          <Button className="w-full" variant="destructive">
            Cancel active run
          </Button>
        ) : (
          <Button className="w-full">
            {data.runs.length > 0 ? (
              <ArrowCounterClockwiseIcon />
            ) : (
              <PlayIcon />
            )}
            {data.runs.length > 0 ? "Re-run triage" : "Start triage"}
            <CaretDownIcon className="text-primary-foreground/60" />
          </Button>
        )}
        {latest && (
          <Button
            className="w-full"
            nativeButton={false}
            render={<Link href={`/triage/runs/${latest._id}`} />}
            variant="outline"
          >
            <ListMagnifyingGlassIcon />
            {isLive ? "Follow live transcript" : "View latest transcript"}
          </Button>
        )}
        <Button
          className="w-full"
          nativeButton={false}
          render={
            <a
              href={data.ticket.jiraUrl}
              rel="noopener noreferrer"
              target="_blank"
            />
          }
          variant="outline"
        >
          <ArrowSquareOutIcon />
          Open in Jira
        </Button>
      </div>
    </Card>
  );
}

function ContextCard({
  data,
  jiraMeta,
}: {
  data: DashboardData;
  jiraMeta: JiraMeta | undefined;
}) {
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: "Board status",
      value: TICKET_STATUS_LABELS[data.ticket.status],
    },
    { label: "Issue type", value: data.ticket.issueType ?? "—" },
    { label: "Jira status", value: jiraMeta?.status ?? "…" },
    { label: "Reporter", value: jiraMeta?.reporter ?? "…" },
    {
      label: "Created",
      value: jiraMeta ? formatDate(jiraMeta.createdAt) : "…",
    },
  ];
  return (
    <Card title="Ticket">
      <div className="space-y-2 px-4 pb-4">
        {rows.map((row) => (
          <div className="flex items-center gap-2 text-xs" key={row.label}>
            <span className="text-muted-foreground">{row.label}</span>
            <span className="ml-auto text-right font-medium">{row.value}</span>
          </div>
        ))}
        {jiraMeta && jiraMeta.affectedVersions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-muted-foreground text-xs">Affects</span>
            {jiraMeta.affectedVersions.map((version) => (
              <span
                className="rounded-md bg-muted/60 px-1.5 py-0.5 font-mono text-muted-foreground text-xs"
                key={version}
              >
                {version}
              </span>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

function ArtifactsCard({ run }: { run: DashboardRun | undefined }) {
  const artifacts = run?.artifacts ?? [];
  if (artifacts.length === 0) {
    return null;
  }
  return (
    <Card title="Artifacts">
      <div className="space-y-2 px-4 pb-4">
        {artifacts.map((artifact) =>
          artifact.url === null ? null : artifact.fileType.startsWith(
              "image/"
            ) ? (
            <a
              className="block"
              href={artifact.url}
              key={artifact._id}
              rel="noopener noreferrer"
              target="_blank"
            >
              <img
                alt={artifact.displayName}
                className="h-28 w-full rounded-md border bg-muted object-cover transition-opacity hover:opacity-90"
                src={artifact.url}
              />
              <div className="mt-1 truncate text-muted-foreground text-xs">
                {artifact.displayName}
              </div>
            </a>
          ) : (
            <a
              className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs transition-colors hover:bg-muted/40"
              download={artifact.fileName}
              href={artifact.url}
              key={artifact._id}
              rel="noopener noreferrer"
              target="_blank"
            >
              <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate">{artifact.displayName}</span>
            </a>
          )
        )}
      </div>
    </Card>
  );
}

function FeedbackCard({ runs }: { runs: DashboardRun[] }) {
  const entries = runs.flatMap((run) => run.feedback);
  if (entries.length === 0) {
    return null;
  }
  return (
    <Card title="Harness feedback">
      <div className="pb-1">
        {entries.map((entry) => (
          <FeedbackRow entry={entry} key={entry._id} />
        ))}
      </div>
    </Card>
  );
}

function FeedbackRow({ entry }: { entry: DashboardRun["feedback"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t">
      <button
        className="flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors hover:bg-muted/40"
        onClick={() => setOpen(true)}
        type="button"
      >
        <MegaphoneIcon className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate text-xs">{entry.summary}</span>
        <CaretRightIcon className="size-3 shrink-0 text-muted-foreground/60" />
      </button>
      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <div className="font-medium text-[10px] text-muted-foreground uppercase tracking-wide">
              {FEEDBACK_CATEGORY_LABELS[entry.category]}
            </div>
            <DialogTitle className="text-sm leading-snug">
              {entry.summary}
            </DialogTitle>
          </DialogHeader>
          <p className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap break-words text-muted-foreground text-xs leading-relaxed">
            {entry.detail}
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function VariantA({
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
  const showPrevious = (isLive || isFailed) && finished !== undefined;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-4 p-4 pb-24 lg:p-6">
        <header>
          <div className="font-mono text-muted-foreground text-xs">
            {data.ticket.jiraKey}
          </div>
          <h1 className="mt-1 font-semibold text-lg leading-snug">
            {data.ticket.summary}
          </h1>
        </header>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 space-y-4">
            {latest === undefined && <EmptyBlock />}
            {isLive && latest && <LiveBlock run={latest} />}
            {isFailed && latest && <FailedBlock run={latest} />}
            {!(isLive || isFailed) && finished && (
              <ResultBlock label="Triage result" run={finished} />
            )}
            {showPrevious && finished && (
              <ResultBlock label="Previous result" muted run={finished} />
            )}
            {finished && (
              <MatrixCard run={finished} stale={isLive || isFailed} />
            )}
            {data.runs.length > 0 && <RunsCard runs={data.runs} />}
          </div>
          <div className="space-y-4">
            <ActionsCard data={data} />
            <ContextCard data={data} jiraMeta={jiraMeta} />
            <ArtifactsCard run={finished} />
            <FeedbackCard runs={data.runs} />
          </div>
        </div>
      </div>
    </div>
  );
}
