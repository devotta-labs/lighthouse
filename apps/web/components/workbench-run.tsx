"use client";

import {
  ArrowLeftIcon,
  DotsThreeIcon,
  GlobeIcon,
  PlayIcon,
  SidebarSimpleIcon,
  StopCircleIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { responseError } from "@workspace/backend/validation";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@workspace/ui/components/sheet";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { ArtifactGallery } from "@/components/artifact-gallery";
import { useTicker } from "@/components/dashboard-atoms";
import { HARNESS_LABELS } from "@/components/harness-labels";
import { WorkbenchComposer } from "@/components/workbench-composer";
import { WorkbenchStatusPill } from "@/components/workbench-status";
import { WorkbenchTurnTranscript } from "@/components/workbench-turn-transcript";
import { useTRPC } from "@/lib/trpc/client";
import { LIVE_REFETCH_INTERVAL_MS } from "@/lib/trpc/query-client";
import type { RouterOutputs } from "@/lib/trpc/types";

const relativeTime = (timestamp: number): string => {
  const minutes = Math.max(1, Math.round((Date.now() - timestamp) / 60_000));

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours = Math.round(minutes / 60);

  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
};

const MetaRow = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-center justify-between gap-3">
    <dt className="text-muted-foreground shrink-0">{label}</dt>
    <dd className="min-w-0 truncate text-right" title={value}>
      {value}
    </dd>
  </div>
);

const removeQueuedTurn = async (turnId: string): Promise<void> => {
  try {
    const response = await fetch(`/api/workbench/turns/${turnId}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      throw new Error(
        await responseError(
          response,
          `Request failed with status ${response.status}`
        )
      );
    }
  } catch (error) {
    toast.error("Could not remove queued turn", {
      description: String(error),
    });
  }
};

type WorkbenchRunData = NonNullable<RouterOutputs["workbenchRuns"]["get"]>;

const isTerminalStatus = (status: WorkbenchRunData["run"]["status"]) =>
  status === "ended" || status === "failed";

const WorkbenchRunDetails = ({
  run,
  artifacts,
  terminal,
  acting,
  action,
  activeSharedInstances,
  turnCount,
}: {
  run: WorkbenchRunData["run"];
  artifacts: RouterOutputs["workbenchRuns"]["artifactsForRun"];
  terminal: boolean;
  acting: boolean;
  action: (name: "cancel" | "end") => Promise<void>;
  activeSharedInstances: WorkbenchRunData["run"]["sharedInstances"];
  turnCount: number;
}) => {
  const router = useRouter();

  return (
    <>
      <section>
        <div className="flex items-start justify-between gap-3">
          <div>
            <WorkbenchStatusPill status={run.status} />
            {run.status !== "running" && (
              <p className="text-muted-foreground mt-2 text-xs">
                {run.status === "queued" && "Waiting for an execution slot."}
                {run.status === "idle" && "Ready for a follow-up."}
                {run.status === "ended" && "The sandbox was destroyed."}
                {run.status === "failed" && "The run ended with an error."}
              </p>
            )}
          </div>
          {!terminal && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    aria-label="Run actions"
                    className="size-11 md:size-8"
                    disabled={acting}
                    size="icon"
                    variant="ghost"
                  />
                }
              >
                <DotsThreeIcon weight="bold" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="[&_[role=menuitem]]:min-h-11 md:[&_[role=menuitem]]:min-h-0"
              >
                {run.status === "running" && (
                  <DropdownMenuItem onClick={() => action("cancel")}>
                    <StopCircleIcon />
                    Cancel turn
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => action("end")}
                >
                  <StopCircleIcon />
                  End run
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {terminal && (
          <Button
            className="mt-3 h-11 w-full md:h-8"
            onClick={() => router.push("/workbench")}
            variant="outline"
          >
            <PlayIcon />
            Start a new run
          </Button>
        )}
      </section>
      <section>
        <h3 className="mb-2 text-sm font-medium">Details</h3>
        <dl className="space-y-2 text-xs">
          <MetaRow
            label="Database"
            value={run.databaseName ?? "Not specified"}
          />
          <MetaRow label="Harness" value={HARNESS_LABELS[run.harness]} />
          <MetaRow label="Started by" value={run.startedByName} />
          <MetaRow label="Started" value={relativeTime(run.createdAt)} />
          <MetaRow label="Turns" value={String(turnCount)} />
        </dl>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-medium">Public URLs</h3>
        {activeSharedInstances.length === 0 ? (
          <p className="text-muted-foreground text-xs">No public URLs</p>
        ) : (
          <ul className="space-y-1.5">
            {activeSharedInstances.map((instance) => (
              <li className="flex items-center gap-1.5" key={instance.port}>
                <GlobeIcon className="text-foreground size-3 shrink-0" />
                <span className="text-muted-foreground shrink-0 text-xs">
                  :{instance.port}
                </span>
                <a
                  className="text-foreground truncate text-xs underline"
                  href={instance.url}
                  rel="noopener"
                  target="_blank"
                >
                  {instance.url}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="mb-2 text-sm font-medium">Artifacts</h3>
        {artifacts.length === 0 ? (
          <p className="text-muted-foreground text-xs">No artifacts yet</p>
        ) : (
          <ArtifactGallery artifacts={artifacts} />
        )}
      </section>
    </>
  );
};

export const WorkbenchRun = ({ runId }: { runId: string }) => {
  const now = useTicker(true);
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const { data } = useSuspenseQuery(
    trpc.workbenchRuns.get.queryOptions(
      { runId },
      {
        refetchInterval: (query) => {
          const status = query.state.data?.run.status;

          return status === undefined || isTerminalStatus(status)
            ? false
            : LIVE_REFETCH_INTERVAL_MS;
        },
      }
    )
  );

  const artifactsLive = data !== null && !isTerminalStatus(data.run.status);

  const { data: artifacts } = useSuspenseQuery(
    trpc.workbenchRuns.artifactsForRun.queryOptions(
      { runId },
      { refetchInterval: artifactsLive ? LIVE_REFETCH_INTERVAL_MS : false }
    )
  );

  const [acting, setActing] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailsButton = useRef<HTMLButtonElement>(null);

  if (!data) {
    return (
      <div className="flex h-full items-center justify-center">
        <Marker className="max-w-sm">
          <MarkerIcon>
            <WarningCircleIcon />
          </MarkerIcon>
          <MarkerContent>This Workbench run does not exist.</MarkerContent>
        </Marker>
      </div>
    );
  }

  const { run, turns } = data;

  const visibleTurns = turns.filter(
    (
      turn
    ): turn is typeof turn & {
      status: "running" | "finished" | "cancelled" | "failed";
    } => turn.status !== "queued"
  );

  const queuedTurns = turns.filter((turn) => turn.status === "queued");
  const terminal = isTerminalStatus(run.status);

  const activeSharedInstances = run.sharedInstances.filter(
    (instance) => instance.expiresAt > now
  );

  const action = async (name: "cancel" | "end") => {
    setActing(true);

    try {
      const response = await fetch(`/api/workbench/runs/${runId}/actions`, {
        body: JSON.stringify({ action: name }),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });

      if (!response.ok) {
        throw new Error(`Action failed with status ${response.status}`);
      }

      await queryClient.invalidateQueries();
    } catch (error) {
      toast.error(`Could not ${name} run`, { description: String(error) });
    } finally {
      setActing(false);
    }
  };

  const runDetails = (
    <WorkbenchRunDetails
      run={run}
      artifacts={artifacts}
      terminal={terminal}
      acting={acting}
      action={action}
      activeSharedInstances={activeSharedInstances}
      turnCount={visibleTurns.length}
    />
  );

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1 xl:hidden">
        <Button
          className="h-11"
          nativeButton={false}
          render={<Link href="/workbench" />}
          variant="ghost"
        >
          <ArrowLeftIcon />
          Runs
        </Button>
        <div className="flex items-center gap-2">
          <WorkbenchStatusPill status={run.status} />
          <Button
            aria-expanded={detailsOpen}
            aria-haspopup="dialog"
            className="h-11"
            onClick={() => setDetailsOpen(true)}
            ref={detailsButton}
            variant="outline"
          >
            <SidebarSimpleIcon />
            Details
          </Button>
        </div>
      </div>
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain xl:pr-96">
        <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-6 px-3 py-4 sm:gap-8 sm:px-6 sm:py-8">
          {visibleTurns.map((turn) => (
            <WorkbenchTurnTranscript
              attachments={turn.attachments}
              error={turn.error}
              finalResponse={turn.finalResponse}
              finishedAt={turn.finishedAt}
              hasTranscript={turn.hasTranscript}
              key={turn.id}
              prompt={turn.prompt}
              startedAt={turn.startedAt}
              status={turn.status}
              turnId={turn.id}
              workflowRunId={turn.workflowRunId}
            />
          ))}
          {run.status === "ended" && (
            <p className="text-muted-foreground border-t pt-4 text-center text-xs">
              Run ended — the sandbox was destroyed
            </p>
          )}
          {run.status === "failed" && (
            <Marker appearance="destructive">
              <MarkerIcon>
                <WarningCircleIcon />
              </MarkerIcon>
              <MarkerContent>
                The run failed and its sandbox was destroyed.
              </MarkerContent>
            </Marker>
          )}
        </div>
      </div>
      {!terminal && (
        <div className="pb-safe-3 shrink-0 px-3 sm:px-4 sm:pb-4 xl:pr-96">
          <div className="mx-auto max-w-3xl">
            {queuedTurns.length > 0 && (
              <div className="bg-background mx-auto w-[95%] border border-b-0 px-3 py-2">
                <p className="text-muted-foreground mb-1.5 text-xs font-medium">
                  {queuedTurns.length} queued
                </p>
                <ul className="max-h-28 space-y-1 overflow-y-auto overscroll-contain">
                  {queuedTurns.map((turn, index) => (
                    <li
                      className="group flex items-center gap-2 text-sm"
                      key={turn.id}
                    >
                      <span className="text-muted-foreground min-w-0 flex-1 truncate">
                        {turn.prompt}
                      </span>
                      {!(
                        ((run.status === "queued" || run.status === "idle") &&
                          index === 0) ||
                        turn.id.startsWith("optimistic:")
                      ) && (
                        <Button
                          aria-label="Remove queued turn"
                          className="size-11 md:size-8"
                          onClick={() => {
                            (async () => {
                              try {
                                await removeQueuedTurn(turn.id);

                                return await queryClient.invalidateQueries();
                              } catch {
                                // Cleanup is best effort; the caller handles the primary failure.
                              }
                            })();
                          }}
                          size="icon"
                          variant="ghost"
                        >
                          <TrashIcon />
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <WorkbenchComposer runId={run.id} />
          </div>
        </div>
      )}
      <aside
        aria-label="Run details"
        className="bg-background absolute top-4 right-4 hidden max-h-[calc(100%-2rem)] w-80 flex-col gap-5 overflow-y-auto rounded-lg border p-4 shadow-sm xl:flex"
      >
        {runDetails}
      </aside>
      <Sheet onOpenChange={setDetailsOpen} open={detailsOpen}>
        <SheetContent
          className="max-h-[85dvh] [&_[data-slot=sheet-close]]:size-11"
          finalFocus={detailsButton}
          side="bottom"
        >
          <SheetHeader appearance="detail" className="shrink-0">
            <SheetTitle>Run details</SheetTitle>
            <SheetDescription>
              Status, actions, and artifacts for this run.
            </SheetDescription>
          </SheetHeader>
          <div className="pb-safe-4 flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain p-4">
            {runDetails}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
};
