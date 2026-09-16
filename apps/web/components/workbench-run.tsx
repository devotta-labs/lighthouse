"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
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
import type { api } from "@workspace/backend/convex/_generated/api";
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
import type { Preloaded } from "convex/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { ArtifactGallery } from "@/components/artifact-gallery";
import { HARNESS_LABELS } from "@/components/harness-icon";
import { WorkbenchComposer } from "@/components/workbench-composer";
import { WorkbenchStatusPill } from "@/components/workbench-status";
import { WorkbenchTurnTranscript } from "@/components/workbench-turn-transcript";

const relativeTime = (timestamp: number): string => {
  const minutes = Math.max(1, Math.round((Date.now() - timestamp) / 60_000));
  if (minutes < 60) {
    return `${minutes}m ago`;
  }
  const hours = Math.round(minutes / 60);
  return hours < 24 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`;
};

export function WorkbenchRun({
  preloadedArtifacts,
  preloadedRun,
  runId,
}: {
  preloadedArtifacts: Preloaded<typeof api.workbenchRuns.artifactsForRun>;
  preloadedRun: Preloaded<typeof api.workbenchRuns.get>;
  runId: string;
}) {
  const data = usePreloadedAuthQuery(preloadedRun);
  const artifacts = usePreloadedAuthQuery(preloadedArtifacts) ?? [];
  const router = useRouter();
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
  const terminal = run.status === "ended" || run.status === "failed";
  const activeSharedInstances = run.sharedInstances.filter(
    (instance) => instance.expiresAt > Date.now()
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
    } catch (error) {
      toast.error(`Could not ${name} run`, { description: String(error) });
    } finally {
      setActing(false);
    }
  };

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

  const runDetails = (
    <>
      <section>
        <div className="flex items-start justify-between gap-3">
          <div>
            <WorkbenchStatusPill status={run.status} />
            {run.status !== "running" && (
              <p className="mt-2 text-muted-foreground text-xs">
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
                  className="text-destructive"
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
        <h3 className="mb-2 font-medium text-sm">Details</h3>
        <dl className="space-y-2 text-xs">
          <MetaRow
            label="Database"
            value={run.databaseName ?? "Not specified"}
          />
          <MetaRow label="Harness" value={HARNESS_LABELS[run.harness]} />
          <MetaRow label="Started by" value={run.startedByName} />
          <MetaRow label="Started" value={relativeTime(run._creationTime)} />
          <MetaRow label="Turns" value={String(visibleTurns.length)} />
        </dl>
      </section>
      <section>
        <h3 className="mb-2 font-medium text-sm">Public URLs</h3>
        {activeSharedInstances.length === 0 ? (
          <p className="text-muted-foreground text-xs">No public URLs</p>
        ) : (
          <ul className="space-y-1.5">
            {activeSharedInstances.map((instance) => (
              <li className="flex items-center gap-1.5" key={instance.port}>
                <GlobeIcon className="size-3 shrink-0 text-foreground" />
                <span className="shrink-0 text-muted-foreground text-xs">
                  :{instance.port}
                </span>
                <a
                  className="truncate text-foreground text-xs underline"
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
        <h3 className="mb-2 font-medium text-sm">Artifacts</h3>
        {artifacts.length === 0 ? (
          <p className="text-muted-foreground text-xs">No artifacts yet</p>
        ) : (
          <ArtifactGallery artifacts={artifacts} />
        )}
      </section>
    </>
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
        <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 px-3 py-4 sm:gap-8 sm:px-6 sm:py-8">
          {visibleTurns.map((turn) => (
            <WorkbenchTurnTranscript
              attachments={turn.attachments}
              error={turn.error}
              finalResponse={turn.finalResponse}
              finishedAt={turn.finishedAt}
              hasTranscript={turn.hasTranscript}
              key={turn._id}
              prompt={turn.prompt}
              startedAt={turn.startedAt}
              status={turn.status}
              turnId={turn._id}
              workflowRunId={turn.workflowRunId}
            />
          ))}
          {run.status === "ended" && (
            <p className="border-t pt-4 text-center text-muted-foreground text-xs">
              Run ended — the sandbox was destroyed
            </p>
          )}
          {run.status === "failed" && (
            <Marker className="text-red-600">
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
        <div className="shrink-0 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-4 xl:pr-96">
          <div className="mx-auto max-w-3xl">
            {queuedTurns.length > 0 && (
              <div className="mx-auto w-[95%] border border-b-0 bg-background px-3 py-2">
                <p className="mb-1.5 font-medium text-muted-foreground text-xs">
                  {queuedTurns.length} queued
                </p>
                <ul className="max-h-28 space-y-1 overflow-y-auto overscroll-contain">
                  {queuedTurns.map((turn, index) => (
                    <li
                      className="group flex items-center gap-2 text-sm"
                      key={turn._id}
                    >
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {turn.prompt}
                      </span>
                      {!(
                        ((run.status === "queued" || run.status === "idle") &&
                          index === 0) ||
                        turn._id.startsWith("optimistic:")
                      ) && (
                        <Button
                          aria-label="Remove queued turn"
                          className="size-11 md:size-8"
                          onClick={() => {
                            removeQueuedTurn(turn._id).catch(() => undefined);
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
            <WorkbenchComposer runId={run._id} />
          </div>
        </div>
      )}
      <aside
        aria-label="Run details"
        className="absolute top-4 right-4 hidden max-h-[calc(100%-2rem)] w-80 flex-col gap-5 overflow-y-auto rounded-lg border bg-background p-4 shadow-sm xl:flex"
      >
        {runDetails}
      </aside>
      <Sheet onOpenChange={setDetailsOpen} open={detailsOpen}>
        <SheetContent
          className="max-h-[85dvh] [&_[data-slot=sheet-close]]:size-11"
          finalFocus={detailsButton}
          side="bottom"
        >
          <SheetHeader className="shrink-0 border-b pr-16">
            <SheetTitle>Run details</SheetTitle>
            <SheetDescription>
              Status, actions, and artifacts for this run.
            </SheetDescription>
          </SheetHeader>
          <div className="flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {runDetails}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right" title={value}>
        {value}
      </dd>
    </div>
  );
}
