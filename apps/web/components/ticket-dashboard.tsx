"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import {
  convexAction,
  convexQuery,
  useConvexMutation,
} from "@convex-dev/react-query";
import {
  ArrowCounterClockwiseIcon,
  ArrowSquareOutIcon,
  CaretDownIcon,
  CaretRightIcon,
  CheckIcon,
  DotsThreeVerticalIcon,
  DownloadSimpleIcon,
  FileIcon,
  ListMagnifyingGlassIcon,
  MegaphoneIcon,
  PlayIcon,
  TrashIcon,
  TrendDownIcon,
  TrendUpIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Response } from "@workspace/ui/components/response";
import { cn } from "@workspace/ui/lib/utils";
import type { Preloaded } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { startTriage } from "@/app/triage/actions";
import {
  CancelRunDialog,
  useCancelTriage,
} from "@/components/cancel-run-dialog";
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
import { RunTimelinePrototype } from "@/components/prototypes/run-timeline-prototype";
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

const SHOW_RUN_TIMELINE_PROTOTYPE = process.env.NODE_ENV !== "production";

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
        <Response
          className="mt-2 text-muted-foreground"
          disallowedElements={["img"]}
          mode="static"
        >
          {run.result.summary}
        </Response>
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
        <div className="px-4 pb-3 pl-[38px]">
          <Response
            className="text-muted-foreground text-xs"
            disallowedElements={["img"]}
            mode="static"
          >
            {check.details}
          </Response>
        </div>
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
              <span className="w-7 font-mono text-muted-foreground text-xs tabular-nums leading-none">
                #{total - index}
              </span>
              {run.result && (
                <span
                  className={cn(
                    "flex w-36 items-center gap-1.5 font-medium text-xs leading-none",
                    VERDICT_TEXT_STYLES[run.result.overallVerdict]
                  )}
                >
                  <VerdictDot verdict={run.result.overallVerdict} />
                  {OVERALL_VERDICT_LABELS[run.result.overallVerdict]}
                </span>
              )}
              {!run.result && run.status !== "running" && (
                <RunStatusPill
                  className="w-fit leading-none"
                  status={run.status}
                />
              )}
              {changed && (
                <span className="flex items-center gap-1 text-amber-600 text-xs leading-none dark:text-amber-500">
                  {run.result?.overallVerdict === "reproduced" ? (
                    <TrendUpIcon className="size-3.5" />
                  ) : (
                    <TrendDownIcon className="size-3.5" />
                  )}
                  changed
                </span>
              )}
              {run.harness && (
                <span className="ml-auto flex items-center gap-1.5 text-muted-foreground text-xs leading-none">
                  <HarnessIcon className="size-3.5" provider={run.harness} />
                  {HARNESS_LABELS[run.harness]}
                </span>
              )}
              <span
                className={cn(
                  "text-muted-foreground text-xs tabular-nums leading-none",
                  !run.harness && "ml-auto"
                )}
              >
                {runDuration(run, now) ?? "—"}
              </span>
              <span className="hidden w-28 text-right text-muted-foreground text-xs tabular-nums leading-none sm:block">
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

const HARNESS_OPTIONS: ExecutionHarnessProvider[] = ["claude-code", "codex"];

function TriageRunDialog({
  open,
  onOpenChange,
  jiraKey,
  isCodexConfigured,
  hasRuns,
  defaultHarness,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jiraKey: string;
  isCodexConfigured: boolean;
  hasRuns: boolean;
  defaultHarness: ExecutionHarnessProvider;
}) {
  const [selected, setSelected] = useState<ExecutionHarnessProvider | null>(
    null
  );
  const [isStarting, startTransition] = useTransition();
  const harness = selected ?? defaultHarness;
  const actionLabel = hasRuns ? "Re-run triage" : "Start triage";

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setSelected(null);
    }
    onOpenChange(next);
  };

  const submit = () => {
    startTransition(async () => {
      const result = await startTriage(jiraKey, harness);
      if (result.ok) {
        toast.success(hasRuns ? "Triage re-run started" : "Triage started");
        handleOpenChange(false);
      } else {
        toast.error(result.error);
      }
    });
  };

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{actionLabel}</DialogTitle>
          <DialogDescription>
            Choose the harness the agent should use for this run.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          {HARNESS_OPTIONS.map((option) => {
            const isSelected = harness === option;
            const isUnavailable = option === "codex" && !isCodexConfigured;
            return (
              <button
                aria-pressed={isSelected}
                className={cn(
                  "flex w-full items-center gap-2 rounded-none border px-3 py-2.5 text-left text-sm transition-colors",
                  isSelected
                    ? "border-primary bg-primary/5"
                    : "hover:bg-muted/40",
                  isUnavailable && "opacity-50"
                )}
                disabled={isUnavailable || isStarting}
                key={option}
                onClick={() => setSelected(option)}
                type="button"
              >
                <HarnessIcon className="size-4 shrink-0" provider={option} />
                {HARNESS_LABELS[option]}
                {isUnavailable && (
                  <span className="ml-auto text-muted-foreground text-xs">
                    Not configured
                  </span>
                )}
                {isSelected && (
                  <CheckIcon className="ml-auto size-4 text-primary" />
                )}
              </button>
            );
          })}
        </div>
        <DialogFooter>
          <Button
            disabled={isStarting}
            onClick={() => handleOpenChange(false)}
            variant="outline"
          >
            Cancel
          </Button>
          <Button disabled={isStarting} onClick={submit}>
            {hasRuns ? <ArrowCounterClockwiseIcon /> : <PlayIcon />}
            {isStarting ? "Starting…" : actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
  const hasRuns = data.runs.length > 0;
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isTriageDialogOpen, setIsTriageDialogOpen] = useState(false);
  const router = useRouter();
  const { data: myRole } = useQuery(convexQuery(api.users.myRole, {}));
  const isAdmin = myRole === "admin";
  const cancel = useCancelTriage(
    latest?._id ?? "",
    () => setIsConfirmingCancel(false),
    null
  );
  const moveToDone = useMutation({
    mutationFn: useConvexMutation(api.tickets.close),
    onError: (error) => toast.error(error.message),
    onSuccess: () => toast.success("Moved to done"),
  });
  const reopenTicket = useMutation({
    mutationFn: useConvexMutation(api.tickets.reopen),
    onError: (error) => toast.error(error.message),
    onSuccess: () => toast.success("Ticket reopened"),
  });
  const deleteTicket = useMutation({
    mutationFn: useConvexMutation(api.tickets.remove),
    onError: (error) => toast.error(error.message),
    onSuccess: () => {
      toast.success("Ticket deleted");
      setIsConfirmingDelete(false);
      router.push("/triage");
    },
  });
  const isBusy =
    cancel.isPending ||
    moveToDone.isPending ||
    reopenTicket.isPending ||
    deleteTicket.isPending;
  const defaultHarness: ExecutionHarnessProvider =
    latest?.harness === "codex" && isCodexConfigured ? "codex" : "claude-code";

  return (
    <DashboardCard title="Actions">
      <div className="relative space-y-2 px-4 pb-4">
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={isBusy}
            render={<Button className="w-full" />}
          >
            Actions
            <CaretDownIcon className="ml-auto text-primary-foreground/70" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {!(isLive || isClosed) && (
              <>
                <DropdownMenuItem onClick={() => setIsTriageDialogOpen(true)}>
                  {hasRuns ? <ArrowCounterClockwiseIcon /> : <PlayIcon />}
                  {hasRuns ? "Re-run triage" : "Start triage"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() =>
                    moveToDone.mutate({ ticketId: data.ticket._id })
                  }
                >
                  <CheckIcon />
                  Move to done
                </DropdownMenuItem>
              </>
            )}
            {isClosed && (
              <DropdownMenuItem
                onClick={() =>
                  reopenTicket.mutate({ ticketId: data.ticket._id })
                }
              >
                <ArrowCounterClockwiseIcon />
                Reopen ticket
              </DropdownMenuItem>
            )}
            {isLive && (
              <DropdownMenuItem
                onClick={() => setIsConfirmingCancel(true)}
                variant="destructive"
              >
                <XCircleIcon />
                Cancel active run
              </DropdownMenuItem>
            )}
            {isAdmin && (
              <DropdownMenuItem
                disabled={isLive}
                onClick={() => setIsConfirmingDelete(true)}
                variant="destructive"
              >
                <TrashIcon />
                Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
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
      </div>
      {latest && (
        <CancelRunDialog
          isPending={cancel.isPending}
          onConfirm={cancel.requestCancel}
          onOpenChange={setIsConfirmingCancel}
          open={isConfirmingCancel}
        />
      )}
      <TriageRunDialog
        defaultHarness={defaultHarness}
        hasRuns={hasRuns}
        isCodexConfigured={isCodexConfigured}
        jiraKey={data.ticket.jiraKey}
        onOpenChange={setIsTriageDialogOpen}
        open={isTriageDialogOpen}
      />
      <AlertDialog
        onOpenChange={setIsConfirmingDelete}
        open={isConfirmingDelete}
      >
        <AlertDialogContent overlayProps={{ forceRender: true }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete ticket?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the imported ticket along with all of its
              triage runs and related data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteTicket.isPending}>
              Keep ticket
            </AlertDialogCancel>
            <Button
              disabled={deleteTicket.isPending}
              onClick={() => deleteTicket.mutate({ ticketId: data.ticket._id })}
              variant="destructive"
            >
              <TrashIcon />
              {deleteTicket.isPending ? "Deleting…" : "Delete ticket"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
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
      </div>
    </DashboardCard>
  );
}

function ArtifactRow({
  artifact,
  url,
}: {
  artifact: DashboardRun["artifacts"][number];
  url: string;
}) {
  const [isDownloading, setIsDownloading] = useState(false);

  const viewArtifact = () => {
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const downloadArtifact = async () => {
    setIsDownloading(true);
    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`Download failed with status ${response.status}`);
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = artifact.fileName;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    } catch {
      toast.error("Could not download artifact");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs">
      <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{artifact.displayName}</span>
        <span className="block truncate font-mono text-[11px] text-muted-foreground">
          {artifact.fileName}
        </span>
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Actions for ${artifact.displayName}`}
          disabled={isDownloading}
          render={<Button size="icon-xs" variant="ghost" />}
        >
          <DotsThreeVerticalIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={viewArtifact}>
            <ArrowSquareOutIcon />
            View
          </DropdownMenuItem>
          <DropdownMenuItem onClick={downloadArtifact}>
            <DownloadSimpleIcon />
            Download
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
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
        {artifacts.map((artifact) =>
          artifact.url ? (
            <ArtifactRow
              artifact={artifact}
              key={artifact._id}
              url={artifact.url}
            />
          ) : null
        )}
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
            {SHOW_RUN_TIMELINE_PROTOTYPE ? (
              <RunTimelinePrototype jiraKey={data.ticket.jiraKey} />
            ) : (
              <>
                {!latest && <EmptyBlock />}
                {isLive && latest && (
                  <LiveBlock jiraKey={data.ticket.jiraKey} run={latest} />
                )}
                {isFailed && latest && <FailedBlock run={latest} />}
                {!(isLive || isFailed) && latestFinished?.result && (
                  <ResultBlock label="Triage result" run={latestFinished} />
                )}
                {showPreviousResult && lastGoodResult && (
                  <ResultBlock
                    label="Previous result"
                    muted
                    run={lastGoodResult}
                  />
                )}
              </>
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

export function TicketDashboard({
  jiraKey,
  isCodexConfigured,
  preloadedDashboard,
}: {
  jiraKey: string;
  isCodexConfigured: boolean;
  preloadedDashboard: Preloaded<typeof api.tickets.dashboard>;
}) {
  const data = usePreloadedAuthQuery(preloadedDashboard);
  const { data: jiraMetadata } = useQuery({
    ...convexAction(api.jira.issueMetadata, { jiraKey }),
    enabled: data !== undefined && data !== null,
    staleTime: JIRA_METADATA_STALE_TIME,
  });

  if (!data) {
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
