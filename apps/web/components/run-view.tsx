"use client";

import { convexQuery } from "@convex-dev/react-query";
import {
  ArrowLeftIcon,
  ArrowSquareOutIcon,
  DotsThreeIcon,
  ListMagnifyingGlassIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@workspace/ui/components/popover";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import Link from "next/link";
import { useCallback, useState, useSyncExternalStore } from "react";
import {
  CancelRunDialog,
  useCancelTriage,
} from "@/components/cancel-run-dialog";
import { RunResultCard } from "@/components/run-result-card";
import { RunStatusWidget } from "@/components/run-status-widget";
import { RunTranscript } from "@/components/run-transcript";
import { TICKET_STATUS_LABELS } from "@/lib/triage/status";

const WIDE_RUN_LAYOUT_QUERY = "(min-width: 1536px)";

function subscribeToWideRunLayout(onChange: () => void) {
  const mediaQuery = window.matchMedia(WIDE_RUN_LAYOUT_QUERY);
  mediaQuery.addEventListener("change", onChange);
  return () => mediaQuery.removeEventListener("change", onChange);
}

function getWideRunLayoutSnapshot() {
  return window.matchMedia(WIDE_RUN_LAYOUT_QUERY).matches;
}

function useWideRunLayout() {
  return useSyncExternalStore(
    subscribeToWideRunLayout,
    getWideRunLayoutSnapshot,
    () => false
  );
}

export function RunView({ runId }: { runId: string }) {
  const [lastActivityAt, setLastActivityAt] = useState<number | null>(null);
  const onActivity = useCallback((at: number) => setLastActivityAt(at), []);
  const isWideRunLayout = useWideRunLayout();
  const [isConfirming, setIsConfirming] = useState(false);

  const { data, isPending, isError } = useQuery(
    convexQuery(api.runs.watch, { runId: runId as Id<"triageRuns"> })
  );

  const run = data?.run;
  const dashboardHref = data?.ticket?.jiraKey
    ? `/triage/${data.ticket.jiraKey}`
    : "/triage";
  const cancel = useCancelTriage(
    runId,
    () => setIsConfirming(false),
    dashboardHref
  );

  if (isPending) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  if (isError || !data || !run) {
    return (
      <div className="flex h-full flex-col items-start gap-3 p-6">
        <div className="flex items-center gap-2 text-muted-foreground text-sm">
          <WarningCircleIcon className="size-4" />
          This run does not exist.
        </div>
        <Button
          nativeButton={false}
          render={<Link href={dashboardHref} />}
          variant="outline"
        >
          <ArrowLeftIcon />
          Back to board
        </Button>
      </div>
    );
  }

  const ticket = data.ticket;
  const summary = ticket?.summary ?? run.ticketSnapshot.summary;
  const isCancellable =
    run.status === "queued" ||
    run.status === "running" ||
    run.status === "cancelling";
  const tooltipTitle = (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: The heading is the tooltip's keyboard trigger.
    <h1 className="max-w-2xl truncate font-medium text-sm" tabIndex={0}>
      {summary}
    </h1>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b px-6 py-3">
        <Link
          className="inline-flex shrink-0 items-center gap-1.5 text-muted-foreground text-xs transition-colors hover:text-foreground"
          href={dashboardHref}
        >
          <ArrowLeftIcon className="size-3.5" />
          Board
        </Link>
        <div className="flex min-w-0 items-center gap-2 lg:ml-5">
          <span className="shrink-0 font-mono text-muted-foreground text-xs">
            {ticket?.jiraKey ?? "Unknown ticket"}
          </span>
          <Tooltip>
            <TooltipTrigger render={tooltipTitle} />
            <TooltipContent
              align="start"
              className="max-w-sm leading-relaxed"
              side="bottom"
            >
              {summary}
            </TooltipContent>
          </Tooltip>
          {ticket && (
            <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground text-xs">
              {TICKET_STATUS_LABELS[ticket.status]}
            </span>
          )}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-3">
          {!isWideRunLayout && (
            <Popover>
              <PopoverTrigger
                aria-label="Show run details"
                render={<Button size="icon-sm" variant="ghost" />}
              >
                <ListMagnifyingGlassIcon />
              </PopoverTrigger>
              <PopoverContent
                align="end"
                aria-label="Run details"
                className="w-72 p-0"
              >
                <RunStatusWidget
                  className="w-full border-0 shadow-none"
                  jiraKey={ticket?.jiraKey ?? null}
                  lastActivityAt={lastActivityAt}
                  run={run}
                />
              </PopoverContent>
            </Popover>
          )}
          {ticket || isCancellable ? (
            <>
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="Run actions"
                  disabled={cancel.isPending}
                  render={<Button size="icon-sm" variant="ghost" />}
                >
                  <DotsThreeIcon />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {ticket && (
                    <DropdownMenuItem
                      render={
                        <a
                          href={ticket.jiraUrl}
                          rel="noopener noreferrer"
                          target="_blank"
                        />
                      }
                    >
                      <ArrowSquareOutIcon />
                      Open in Jira
                    </DropdownMenuItem>
                  )}
                  {ticket && isCancellable && <DropdownMenuSeparator />}
                  {isCancellable && (
                    <DropdownMenuItem
                      onClick={() => setIsConfirming(true)}
                      variant="destructive"
                    >
                      Cancel
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
              {isCancellable && (
                <CancelRunDialog
                  isPending={cancel.isPending}
                  onConfirm={cancel.requestCancel}
                  onOpenChange={setIsConfirming}
                  open={isConfirming}
                />
              )}
            </>
          ) : null}
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        {run.status === "cancelling" && (
          <p className="border-b px-6 py-2 text-muted-foreground text-xs">
            Cancelling this run and cleaning up its data…
          </p>
        )}
        {run.workflowRunId ? (
          <RunTranscript
            footer={
              run.result ? (
                <RunResultCard result={run.result} runId={run._id} />
              ) : undefined
            }
            key={run.workflowRunId}
            onActivity={onActivity}
            runError={run.error}
            runStatus={run.status}
            startedAt={run.startedAt}
            workedForMs={
              run.startedAt !== undefined && run.finishedAt !== undefined
                ? run.finishedAt - run.startedAt
                : null
            }
            workflowRunId={run.workflowRunId}
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="text-muted-foreground text-sm">
              Waiting for the workflow to attach to this run…
            </p>
          </div>
        )}
        {isWideRunLayout && (
          <div className="absolute top-4 right-4 z-10">
            <RunStatusWidget
              jiraKey={ticket?.jiraKey ?? null}
              lastActivityAt={lastActivityAt}
              run={run}
            />
          </div>
        )}
      </div>
    </div>
  );
}
