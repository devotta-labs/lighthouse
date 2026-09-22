"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import { convexAction, useConvexMutation } from "@convex-dev/react-query";
import {
  ArrowCounterClockwiseIcon,
  CaretDownIcon,
  CaretRightIcon,
  CheckIcon,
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
import { cn } from "@workspace/ui/lib/utils";
import type { Preloaded } from "convex/react";
import { useConvexAuth } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { startTriage } from "@/app/triage/actions";
import { useCurrentUser } from "@/components/auth-boundary";
import {
  CancelRunDialog,
  useCancelTriage,
} from "@/components/cancel-run-dialog";
import {
  RunStatusPill,
  useTicker,
  VerdictDot,
} from "@/components/dashboard-atoms";
import {
  FEEDBACK_CATEGORY_LABELS,
  formatDate,
  formatDateTime,
  runDuration,
} from "@/components/dashboard-format";
import { HarnessIcon } from "@/components/harness-icon";
import { HARNESS_LABELS } from "@/components/harness-labels";
import type { HarnessAvailability } from "@/components/harness-options";
import { firstAvailableHarness } from "@/components/harness-options";
import { HarnessPicker } from "@/components/harness-picker";
import { IssueDialog } from "@/components/issue-dialog";
import type { RerunRequest } from "@/components/rerun-dialog";
import { RerunDialog } from "@/components/rerun-dialog";
import { RunTimeline } from "@/components/run-timeline";
import {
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

const DashboardCard = ({
  title,
  children,
  action,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) => (
  <section className={cn("bg-card rounded-none border shadow-xs", className)}>
    {title && (
      <header className="flex items-center px-4 pt-3 pb-2">
        <h2 className="text-muted-foreground text-xs font-medium">{title}</h2>
        {action && <div className="ml-auto">{action}</div>}
      </header>
    )}
    {children}
  </section>
);

const RunsCard = ({
  jiraKey,
  runs,
}: {
  jiraKey: string;
  runs: DashboardRun[];
}) => {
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
              className="hover:bg-muted/40 flex items-center gap-2.5 border-t px-4 py-2.5 transition-colors"
              href={`/triage/${jiraKey}/runs/${run._id}`}
              key={run._id}
            >
              <span className="text-muted-foreground w-7 font-mono text-xs leading-none tabular-nums">
                #{total - index}
              </span>
              {run.result && (
                <span
                  className={cn(
                    "flex w-36 items-center gap-1.5 text-xs leading-none font-medium",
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
                <span className="text-warning dark:text-warning flex items-center gap-1 text-xs leading-none">
                  {run.result?.overallVerdict === "reproduced" ? (
                    <TrendUpIcon className="size-3.5" />
                  ) : (
                    <TrendDownIcon className="size-3.5" />
                  )}
                  changed
                </span>
              )}
              {run.harness && (
                <span className="text-muted-foreground ml-auto flex items-center gap-1.5 text-xs leading-none">
                  <HarnessIcon className="size-3.5" provider={run.harness} />
                  {HARNESS_LABELS[run.harness]}
                </span>
              )}
              <span
                className={cn(
                  "text-muted-foreground text-xs leading-none tabular-nums",
                  !run.harness && "ml-auto"
                )}
              >
                {runDuration(run, now) ?? "—"}
              </span>
              <span className="text-muted-foreground hidden w-28 text-right text-xs leading-none tabular-nums sm:block">
                {formatDateTime(run.startedAt ?? run._creationTime)}
              </span>
              <CaretRightIcon className="text-muted-foreground/60 size-3 shrink-0" />
            </Link>
          );
        })}
      </div>
    </DashboardCard>
  );
};

const TriageRunDialog = ({
  open,
  onOpenChange,
  jiraKey,
  harnessAvailability,
  defaultHarness,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  jiraKey: string;
  harnessAvailability: HarnessAvailability;
  defaultHarness: ExecutionHarnessProvider;
}) => {
  const [selected, setSelected] = useState<ExecutionHarnessProvider | null>(
    null
  );

  const [isStarting, startTransition] = useTransition();
  const harness = selected ?? defaultHarness;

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
        toast.success("Triage started");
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
          <DialogTitle>Start triage</DialogTitle>
          <DialogDescription>
            Choose the harness the agent should use for this run.
          </DialogDescription>
        </DialogHeader>
        <HarnessPicker
          disabled={isStarting}
          harnessAvailability={harnessAvailability}
          onChange={setSelected}
          value={harness}
        />
        <DialogFooter>
          <Button
            disabled={isStarting}
            onClick={() => handleOpenChange(false)}
            variant="outline"
          >
            Cancel
          </Button>
          <Button
            disabled={isStarting || !harnessAvailability[harness]}
            onClick={submit}
          >
            <PlayIcon />
            {isStarting ? "Starting…" : "Start triage"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const EmptyRunCard = ({
  harnessAvailability,
  jiraKey,
}: {
  harnessAvailability: HarnessAvailability;
  jiraKey: string;
}) => {
  const [isTriageDialogOpen, setIsTriageDialogOpen] = useState(false);

  return (
    <>
      <DashboardCard className="shadow-none">
        <div className="flex flex-col items-start gap-2.5 px-4 py-4">
          <p className="text-muted-foreground text-xs">No triage runs yet</p>
          <Button
            onClick={() => setIsTriageDialogOpen(true)}
            size="sm"
            variant="outline"
          >
            <PlayIcon />
            Start triage
          </Button>
        </div>
      </DashboardCard>
      <TriageRunDialog
        defaultHarness={firstAvailableHarness(harnessAvailability)}
        harnessAvailability={harnessAvailability}
        jiraKey={jiraKey}
        onOpenChange={setIsTriageDialogOpen}
        open={isTriageDialogOpen}
      />
    </>
  );
};

const ActionsCard = ({
  data,
  harnessAvailability,
}: {
  data: DashboardData;
  harnessAvailability: HarnessAvailability;
}) => {
  const latest = data.runs.at(0);
  const isLive = isRunActive(latest);
  const isClosed = data.ticket.status === "closed";
  const hasRuns = data.runs.length > 0;
  const [isConfirmingCancel, setIsConfirmingCancel] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isIssueDialogOpen, setIsIssueDialogOpen] = useState(false);
  const [rerunRequest, setRerunRequest] = useState<RerunRequest | null>(null);
  const router = useRouter();
  const isAdmin = useCurrentUser().role === "admin";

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
    latest?.harness && harnessAvailability[latest.harness]
      ? latest.harness
      : firstAvailableHarness(harnessAvailability);

  return (
    <DashboardCard title="Actions">
      <div className="relative space-y-2 px-4 pb-4">
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={isBusy}
            render={<Button className="w-full" />}
          >
            Actions
            <CaretDownIcon className="text-primary-foreground/70 ml-auto" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {!(isLive || isClosed) && (
              <>
                {hasRuns && (
                  <DropdownMenuItem
                    onClick={() => setRerunRequest({ skipVerifier: false })}
                  >
                    <ArrowCounterClockwiseIcon />
                    Re-run triage
                  </DropdownMenuItem>
                )}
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
          onClick={() => setIsIssueDialogOpen(true)}
          variant="outline"
        >
          View ticket
        </Button>
      </div>
      <IssueDialog
        imported
        importing={false}
        jiraKey={isIssueDialogOpen ? data.ticket.jiraKey : null}
        onImport={() => {
          /* This ticket is already imported. */
        }}
        onOpenChange={setIsIssueDialogOpen}
      />
      {latest && (
        <CancelRunDialog
          isPending={cancel.isPending}
          onConfirm={() => cancel.requestCancel()}
          onOpenChange={setIsConfirmingCancel}
          open={isConfirmingCancel}
        />
      )}
      <RerunDialog
        defaultHarness={defaultHarness}
        harnessAvailability={harnessAvailability}
        jiraKey={data.ticket.jiraKey}
        onClose={() => setRerunRequest(null)}
        request={rerunRequest}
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
};

const ContextCard = ({
  data,
  jiraMetadata,
}: {
  data: DashboardData;
  jiraMetadata: JiraMetadata | undefined;
}) => {
  const rows: { label: string; value: React.ReactNode }[] = [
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
};

const FeedbackRow = ({
  entry,
}: {
  entry: DashboardRun["harnessFeedback"][number];
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="border-t">
      <button
        className="hover:bg-muted/40 flex w-full items-center gap-2 px-4 py-2.5 text-left transition-colors"
        onClick={() => setOpen(true)}
        type="button"
      >
        <MegaphoneIcon className="text-muted-foreground size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-xs">{entry.summary}</span>
        <CaretRightIcon className="text-muted-foreground/60 size-3 shrink-0" />
      </button>
      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <div className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
              {FEEDBACK_CATEGORY_LABELS[entry.category]}
            </div>
            <DialogTitle appearance="compact">{entry.summary}</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground max-h-[60vh] overflow-y-auto text-xs leading-relaxed break-words whitespace-pre-wrap">
            {entry.detail}
          </p>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const FeedbackCard = ({ run }: { run: DashboardRun | undefined }) => {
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
};

const TicketDashboardContent = ({
  data,
  harnessAvailability,
  jiraMetadata,
}: {
  data: DashboardData;
  harnessAvailability: HarnessAvailability;
  jiraMetadata: JiraMetadata | undefined;
}) => {
  const latest = data.runs.at(0);

  const latestFinished = data.runs.find(
    (run) => run.status === "succeeded" || run.status === "failed"
  );

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-4 p-4 pb-24 lg:p-6">
        <header>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground font-mono text-xs">
              {data.ticket.jiraKey}
            </span>
            <span className="bg-muted text-muted-foreground rounded-full px-2 py-0.5 text-xs font-medium">
              {TICKET_STATUS_LABELS[data.ticket.status]}
            </span>
          </div>
          <h1 className="mt-1 text-lg leading-snug font-semibold">
            {data.ticket.summary}
          </h1>
        </header>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 space-y-4">
            {!latest && data.ticket.status !== "closed" && (
              <EmptyRunCard
                harnessAvailability={harnessAvailability}
                jiraKey={data.ticket.jiraKey}
              />
            )}
            {latest && (
              <RunTimeline
                jiraKey={data.ticket.jiraKey}
                run={latest}
                runNumber={data.runs.length}
              />
            )}
            {data.runs.length > 0 && (
              <RunsCard jiraKey={data.ticket.jiraKey} runs={data.runs} />
            )}
          </div>
          <aside className="space-y-4">
            <ActionsCard
              data={data}
              harnessAvailability={harnessAvailability}
            />
            <ContextCard data={data} jiraMetadata={jiraMetadata} />
            <FeedbackCard run={latestFinished} />
          </aside>
        </div>
      </div>
    </div>
  );
};

export const TicketDashboard = ({
  jiraKey,
  harnessAvailability,
  preloadedDashboard,
}: {
  jiraKey: string;
  harnessAvailability: HarnessAvailability;
  preloadedDashboard: Preloaded<typeof api.tickets.dashboard>;
}) => {
  const data = usePreloadedAuthQuery(preloadedDashboard);
  const { isAuthenticated } = useConvexAuth();

  const { data: jiraMetadata } = useQuery({
    ...convexAction(api.jira.issueMetadata, { jiraKey }),
    enabled: isAuthenticated && data !== undefined && data !== null,
    staleTime: JIRA_METADATA_STALE_TIME,
  });

  if (!data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
        <p className="text-sm font-medium">Ticket not imported</p>
        <p className="text-muted-foreground max-w-sm text-xs">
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
      harnessAvailability={harnessAvailability}
      jiraMetadata={jiraMetadata}
    />
  );
};
