"use client";

import {
  convexAction,
  convexQuery,
  useConvexMutation,
} from "@convex-dev/react-query";
import {
  ArrowCounterClockwiseIcon,
  ArrowSquareOutIcon,
  CaretRightIcon,
  FileIcon,
  ListMagnifyingGlassIcon,
  MegaphoneIcon,
  PlayIcon,
  TrendDownIcon,
  TrendUpIcon,
} from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { Skeleton } from "@workspace/ui/components/skeleton";
import { cn } from "@workspace/ui/lib/utils";
import type { FunctionReturnType } from "convex/server";
import Image from "next/image";
import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { startTriage } from "@/app/triage/actions";
import {
  CancelRunDialog,
  useCancelTriage,
} from "@/components/cancel-run-dialog";
import { CloseTicketDialog } from "@/components/close-ticket-dialog";
import {
  FEEDBACK_CATEGORY_LABELS,
  formatDate,
  formatDateTime,
  RunStatusPill,
  runDuration,
  useTicker,
  VerdictDot,
} from "@/components/dashboard-atoms";
import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import {
  CHECK_VERDICT_LABELS,
  OVERALL_VERDICT_LABELS,
  TICKET_STATUS_LABELS,
  VERDICT_TEXT_STYLES,
} from "@/lib/triage/status";

type DashboardData = NonNullable<
  FunctionReturnType<typeof api.tickets.dashboard>
>;
type DashboardRun = DashboardData["runs"][number];
type JiraMetadata = FunctionReturnType<typeof api.jira.issueMetadata>;

const JIRA_METADATA_STALE_TIME = 5 * 60 * 1000;

const isRunActive = (run: DashboardRun | undefined): boolean =>
  run?.status === "queued" ||
  run?.status === "running" ||
  run?.status === "cancelling";

function DashboardCard({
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
  if (!run.result) {
    return null;
  }
  const duration = runDuration(run, now);

  return (
    <DashboardCard className={cn(muted && "bg-muted/30")}>
      <div className="px-4 pt-3.5 pb-4">
        <div className="flex items-center gap-2 text-muted-foreground text-xs">
          {label}
          <span className="ml-auto tabular-nums">
            {run.finishedAt ? formatDateTime(run.finishedAt) : null}
            {duration ? ` · ${duration}` : null}
          </span>
        </div>
        <h2
          className={cn(
            "mt-2 flex items-center gap-2 font-semibold text-base",
            VERDICT_TEXT_STYLES[run.result.overallVerdict]
          )}
        >
          <VerdictDot verdict={run.result.overallVerdict} />
          {OVERALL_VERDICT_LABELS[run.result.overallVerdict]}
        </h2>
        <p className="mt-2 break-words text-muted-foreground text-sm leading-relaxed">
          {run.result.summary}
        </p>
      </div>
    </DashboardCard>
  );
}

function LiveBlock({ jiraKey, run }: { jiraKey: string; run: DashboardRun }) {
  const now = useTicker(true);

  return (
    <DashboardCard>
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
        <p className="mt-2.5 text-muted-foreground text-xs">
          The agent is working on this ticket.
        </p>
        <Button
          className="mt-3 justify-start"
          nativeButton={false}
          render={<Link href={`/triage/${jiraKey}/runs/${run._id}`} />}
          variant="outline"
        >
          <ListMagnifyingGlassIcon />
          See live run
        </Button>
      </div>
    </DashboardCard>
  );
}

function FailedBlock({ run }: { run: DashboardRun }) {
  return (
    <DashboardCard className="border-red-500/30 bg-red-500/3">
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
    </DashboardCard>
  );
}

function EmptyBlock() {
  return (
    <DashboardCard>
      <div className="flex flex-col items-center px-4 py-10 text-center">
        <p className="font-medium text-sm">No triage runs yet</p>
        <p className="mt-1 max-w-sm text-muted-foreground text-xs leading-relaxed">
          Start a run from the actions panel to have an agent attempt to
          reproduce this ticket across DHIS2 versions.
        </p>
      </div>
    </DashboardCard>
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
        aria-expanded={open}
        className={cn(
          "flex w-full items-center gap-2.5 px-4 py-2.5 text-left",
          hasDetails && "transition-colors hover:bg-muted/40"
        )}
        disabled={!hasDetails}
        onClick={() => setOpen((value) => !value)}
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

function MatrixCard({ run, stale }: { run: DashboardRun; stale: boolean }) {
  const checks = run.result?.checks ?? [];

  return (
    <DashboardCard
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
    </DashboardCard>
  );
}

function RunsCard({
  jiraKey,
  runs,
}: {
  jiraKey: string;
  runs: DashboardRun[];
}) {
  const now = useTicker(runs.some((run) => isRunActive(run)));
  const total = runs.length;

  return (
    <DashboardCard title="Runs">
      <div className="pb-1">
        {runs.map((run, index) => {
          const previous = runs.at(index + 1);
          const changed =
            run.result !== undefined &&
            previous?.result !== undefined &&
            run.result.overallVerdict !== previous.result.overallVerdict;

          return (
            <Link
              className="flex items-center gap-2.5 border-t px-4 py-2.5 transition-colors hover:bg-muted/40"
              href={`/triage/${jiraKey}/runs/${run._id}`}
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
              {changed && (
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
    </DashboardCard>
  );
}

function HarnessPicker({
  jiraKey,
  isCodexConfigured,
  hasRuns,
}: {
  jiraKey: string;
  isCodexConfigured: boolean;
  hasRuns: boolean;
}) {
  const [isStarting, startTransition] = useTransition();
  const unavailableDescriptionId = useId();

  const start = (harness: ExecutionHarnessProvider) => {
    startTransition(async () => {
      const result = await startTriage(jiraKey, harness);
      if (result.ok) {
        toast.success(hasRuns ? "Triage re-run started" : "Triage started");
      } else {
        toast.error(result.error);
      }
    });
  };

  return (
    <>
      <Select
        onValueChange={(harness) => {
          if (harness === "claude-code" || harness === "codex") {
            start(harness);
          }
        }}
        value={null}
      >
        <SelectTrigger
          aria-describedby={
            isCodexConfigured ? undefined : unavailableDescriptionId
          }
          aria-label="Start triage with"
          className="w-full border-transparent bg-primary text-primary-foreground hover:bg-primary/80 [&>svg:last-child]:text-primary-foreground/70"
          disabled={isStarting}
        >
          {hasRuns ? <ArrowCounterClockwiseIcon /> : <PlayIcon />}
          <SelectValue
            className="data-placeholder:text-primary-foreground!"
            placeholder={
              isStarting
                ? "Starting…"
                : hasRuns
                  ? "Re-run triage"
                  : "Start triage"
            }
          />
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectItem value="claude-code">
            <HarnessIcon provider="claude-code" />
            Claude
          </SelectItem>
          <SelectItem disabled={!isCodexConfigured} value="codex">
            <HarnessIcon provider="codex" />
            Codex
          </SelectItem>
        </SelectContent>
      </Select>
      {!isCodexConfigured && (
        <span className="sr-only" id={unavailableDescriptionId}>
          Codex is unavailable because no credentials are configured.
        </span>
      )}
    </>
  );
}

function ActionsCard({
  data,
  isCodexConfigured,
}: {
  data: DashboardData;
  isCodexConfigured: boolean;
}) {
  const latest = data.runs.at(0);
  const isLive = isRunActive(latest);
  const isClosed = data.ticket.status === "closed";
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [isConfirmingClose, setIsConfirmingClose] = useState(false);
  const cancel = useCancelTriage(
    latest?._id ?? "",
    () => setIsConfirmingCancel(false),
    null
  );
  const closeTicket = useMutation({
    mutationFn: useConvexMutation(api.tickets.close),
    onError: (error) => toast.error(error.message),
    onSuccess: () => {
      setIsConfirmingClose(false);
      toast.success("Ticket closed");
    },
  });
  const reopenTicket = useMutation({
    mutationFn: useConvexMutation(api.tickets.reopen),
    onError: (error) => toast.error(error.message),
    onSuccess: () => toast.success("Ticket reopened"),
  });

  return (
    <DashboardCard title="Actions">
      <div className="space-y-2 px-4 pb-4">
        {!isLive && (
          <HarnessPicker
            hasRuns={data.runs.length > 0}
            isCodexConfigured={isCodexConfigured}
            jiraKey={data.ticket.jiraKey}
          />
        )}
        {latest && (
          <Button
            className="w-full justify-start"
            nativeButton={false}
            render={
              <Link
                href={`/triage/${data.ticket.jiraKey}/runs/${latest._id}`}
              />
            }
            variant="outline"
          >
            <ListMagnifyingGlassIcon />
            {isLive ? "See live run" : "View latest transcript"}
          </Button>
        )}
        <Button
          className="w-full justify-start"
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
        {isClosed ? (
          <Button
            className="w-full justify-start"
            disabled={reopenTicket.isPending}
            onClick={() => reopenTicket.mutate({ ticketId: data.ticket._id })}
            variant="outline"
          >
            <ArrowCounterClockwiseIcon />
            {reopenTicket.isPending ? "Reopening…" : "Reopen ticket"}
          </Button>
        ) : isLive ? null : (
          <Button
            className="w-full justify-start"
            disabled={closeTicket.isPending}
            onClick={() => setIsConfirmingClose(true)}
            variant="destructive"
          >
            Close ticket
          </Button>
        )}
        {isLive && (
          <Button
            className="w-full justify-start"
            disabled={cancel.isPending}
            onClick={() => setIsConfirmingCancel(true)}
            variant="destructive"
          >
            {cancel.isPending ? "Cancelling…" : "Cancel active run"}
          </Button>
        )}
      </div>
      {latest && (
        <CancelRunDialog
          isPending={cancel.isPending}
          onConfirm={cancel.requestCancel}
          onOpenChange={setIsConfirmingCancel}
          open={isConfirmingCancel}
        />
      )}
      <CloseTicketDialog
        isPending={closeTicket.isPending}
        onConfirm={() => closeTicket.mutate({ ticketId: data.ticket._id })}
        onOpenChange={setIsConfirmingClose}
        open={isConfirmingClose}
      />
    </DashboardCard>
  );
}

function ContextCard({
  data,
  jiraMetadata,
}: {
  data: DashboardData;
  jiraMetadata: JiraMetadata | undefined;
}) {
  const rows: Array<{ label: string; value: React.ReactNode }> = [
    {
      label: "Issue type",
      value: data.ticket.issueType ?? jiraMetadata?.issueType ?? "—",
    },
    { label: "Jira status", value: jiraMetadata?.status ?? "…" },
    { label: "Reporter", value: jiraMetadata?.reporter ?? "…" },
    {
      label: "Created",
      value: jiraMetadata ? formatDate(jiraMetadata.createdAt) : "…",
    },
  ];

  return (
    <DashboardCard title="Ticket context">
      <div className="space-y-2 px-4 pb-4">
        {rows.map((row) => (
          <div className="flex items-center gap-2 text-xs" key={row.label}>
            <span className="text-muted-foreground">{row.label}</span>
            <span className="ml-auto text-right font-medium">{row.value}</span>
          </div>
        ))}
        {jiraMetadata && jiraMetadata.affectedVersions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-muted-foreground text-xs">Affects</span>
            {jiraMetadata.affectedVersions.map((version) => (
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
    </DashboardCard>
  );
}

function ArtifactsCard({ run }: { run: DashboardRun | undefined }) {
  const artifacts = run?.artifacts ?? [];
  if (artifacts.length === 0) {
    return null;
  }

  return (
    <DashboardCard title="Artifacts">
      <div className="space-y-2 px-4 pb-4">
        {artifacts.map((artifact) => {
          if (!artifact.url) {
            return null;
          }
          if (artifact.fileType.startsWith("image/")) {
            return (
              <a
                className="block"
                href={artifact.url}
                key={artifact._id}
                rel="noopener noreferrer"
                target="_blank"
              >
                <Image
                  alt={artifact.displayName}
                  className="h-28 w-full rounded-md border bg-muted object-cover transition-opacity hover:opacity-90"
                  height={112}
                  src={artifact.url}
                  unoptimized
                  width={304}
                />
                <div className="mt-1 truncate text-muted-foreground text-xs">
                  {artifact.displayName}
                </div>
              </a>
            );
          }
          return (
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
          );
        })}
      </div>
    </DashboardCard>
  );
}

function FeedbackRow({
  entry,
}: {
  entry: DashboardRun["harnessFeedback"][number];
}) {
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

function FeedbackCard({ run }: { run: DashboardRun | undefined }) {
  const entries = run?.harnessFeedback ?? [];
  if (entries.length === 0) {
    return null;
  }

  return (
    <DashboardCard title="Harness feedback">
      <div className="pb-1">
        {entries.map((entry) => (
          <FeedbackRow entry={entry} key={entry._id} />
        ))}
      </div>
    </DashboardCard>
  );
}

function TicketDashboardContent({
  data,
  isCodexConfigured,
  jiraMetadata,
}: {
  data: DashboardData;
  isCodexConfigured: boolean;
  jiraMetadata: JiraMetadata | undefined;
}) {
  const latest = data.runs.at(0);
  const latestFinished = data.runs.find(
    (run) => run.status === "succeeded" || run.status === "failed"
  );
  const lastGoodResult = data.runs.find(
    (run) => run.status === "succeeded" && run.result !== undefined
  );
  const isLive = isRunActive(latest);
  const isFailed = latest?.status === "failed";
  const showPreviousResult =
    (isLive || isFailed) && lastGoodResult !== undefined;

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-4 p-4 pb-24 lg:p-6">
        <header>
          <div className="flex items-center gap-2">
            <span className="font-mono text-muted-foreground text-xs">
              {data.ticket.jiraKey}
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground text-xs">
              {TICKET_STATUS_LABELS[data.ticket.status]}
            </span>
          </div>
          <h1 className="mt-1 font-semibold text-lg leading-snug">
            {data.ticket.summary}
          </h1>
        </header>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 space-y-4">
            {!latest && <EmptyBlock />}
            {isLive && latest && (
              <LiveBlock jiraKey={data.ticket.jiraKey} run={latest} />
            )}
            {isFailed && latest && <FailedBlock run={latest} />}
            {!(isLive || isFailed) && latestFinished?.result && (
              <ResultBlock label="Triage result" run={latestFinished} />
            )}
            {showPreviousResult && lastGoodResult && (
              <ResultBlock label="Previous result" muted run={lastGoodResult} />
            )}
            {lastGoodResult && (
              <MatrixCard
                run={lastGoodResult}
                stale={latest?._id !== lastGoodResult._id}
              />
            )}
            {data.runs.length > 0 && (
              <RunsCard jiraKey={data.ticket.jiraKey} runs={data.runs} />
            )}
          </div>
          <aside className="space-y-4">
            <ActionsCard data={data} isCodexConfigured={isCodexConfigured} />
            <ContextCard data={data} jiraMetadata={jiraMetadata} />
            <ArtifactsCard run={latestFinished} />
            <FeedbackCard run={latestFinished} />
          </aside>
        </div>
      </div>
    </div>
  );
}

function DashboardLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-4 p-6">
      <Skeleton className="h-4 w-28" />
      <Skeleton className="h-7 w-2/3" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Skeleton className="h-56 rounded-none" />
        <Skeleton className="h-72 rounded-none" />
      </div>
    </div>
  );
}

export function TicketDashboard({
  jiraKey,
  isCodexConfigured,
}: {
  jiraKey: string;
  isCodexConfigured: boolean;
}) {
  const { data, isError, isPending } = useQuery(
    convexQuery(api.tickets.dashboard, { jiraKey })
  );
  const { data: jiraMetadata } = useQuery({
    ...convexAction(api.jira.issueMetadata, { jiraKey }),
    enabled: data !== undefined && data !== null,
    staleTime: JIRA_METADATA_STALE_TIME,
  });

  if (isPending) {
    return <DashboardLoading />;
  }
  if (isError || !data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
        <p className="font-medium text-sm">Ticket not imported</p>
        <p className="max-w-sm text-muted-foreground text-xs">
          No imported ticket with key{" "}
          <span className="font-mono">{jiraKey}</span> was found.
        </p>
        <Button
          className="mt-2"
          nativeButton={false}
          render={<Link href="/triage" />}
          variant="outline"
        >
          Back to board
        </Button>
      </div>
    );
  }

  return (
    <TicketDashboardContent
      data={data}
      isCodexConfigured={isCodexConfigured}
      jiraMetadata={jiraMetadata}
    />
  );
}
