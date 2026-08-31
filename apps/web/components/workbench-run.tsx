"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import {
  DotsThreeIcon,
  DownloadSimpleIcon,
  FileIcon,
  PlayIcon,
  StopCircleIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import type { api } from "@workspace/backend/convex/_generated/api";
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
import type { Preloaded } from "convex/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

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
  preloadedRun,
  runId,
}: {
  preloadedRun: Preloaded<typeof api.workbenchRuns.get>;
  runId: string;
}) {
  const data = usePreloadedAuthQuery(preloadedRun);
  const router = useRouter();
  const [acting, setActing] = useState(false);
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
  const { run, turns, artifacts, canManage } = data;
  const visibleTurns = turns.filter(
    (
      turn
    ): turn is typeof turn & {
      status: "running" | "finished" | "cancelled" | "failed";
    } => turn.status !== "queued"
  );
  const queuedTurns = turns.filter((turn) => turn.status === "queued");
  const terminal = run.status === "ended" || run.status === "failed";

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

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto xl:pr-96">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-8">
          {visibleTurns.map((turn) => (
            <WorkbenchTurnTranscript
              error={turn.error}
              finishedAt={turn.finishedAt}
              key={turn._id}
              prompt={turn.prompt}
              startedAt={turn.startedAt}
              status={turn.status}
              turnIndex={turn.index}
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
      {!terminal && canManage && (
        <div className="shrink-0 px-4 pb-4 xl:pr-96">
          <div className="mx-auto max-w-3xl">
            {queuedTurns.length > 0 && (
              <div className="mx-auto w-[95%] border border-b-0 bg-background px-3 py-2">
                <p className="mb-1.5 font-medium text-muted-foreground text-xs">
                  {queuedTurns.length} queued
                </p>
                <ul className="space-y-1">
                  {queuedTurns.map((turn) => (
                    <li
                      className="group flex items-center gap-2 text-sm"
                      key={turn._id}
                    >
                      <span className="min-w-0 flex-1 truncate text-muted-foreground">
                        {turn.prompt}
                      </span>
                      <Button
                        aria-label="Remove queued turn"
                        className="opacity-0 group-hover:opacity-100"
                        onClick={() => {
                          fetch(`/api/workbench/turns/${turn._id}`, {
                            method: "DELETE",
                          }).catch(() =>
                            toast.error("Could not remove queued turn")
                          );
                        }}
                        size="icon"
                        variant="ghost"
                      >
                        <TrashIcon />
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <WorkbenchComposer runId={run._id} />
          </div>
        </div>
      )}
      {!(terminal || canManage) && (
        <p className="shrink-0 pb-4 text-center text-muted-foreground text-xs xl:pr-96">
          Only the run owner or an admin can send follow-ups.
        </p>
      )}
      <aside className="absolute top-4 right-4 hidden max-h-[calc(100%-2rem)] w-80 flex-col gap-5 overflow-y-auto rounded-lg border bg-background p-4 shadow-sm xl:flex">
        <section>
          <div className="flex items-start justify-between gap-3">
            <div>
              <WorkbenchStatusPill status={run.status} />
              {run.status !== "running" && (
                <p className="mt-2 text-muted-foreground text-xs">
                  {run.status === "idle" && "Ready for a follow-up."}
                  {run.status === "ended" && "The sandbox was destroyed."}
                  {run.status === "failed" && "The run ended with an error."}
                </p>
              )}
            </div>
            {canManage && !terminal && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      aria-label="Run actions"
                      disabled={acting}
                      size="icon"
                      variant="ghost"
                    />
                  }
                >
                  <DotsThreeIcon weight="bold" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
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
              className="mt-3 w-full"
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
            <MetaRow label="Version" value={run.version} />
            <MetaRow label="Database" value={run.databaseName} />
            <MetaRow label="Harness" value={HARNESS_LABELS[run.harness]} />
            <MetaRow label="Started by" value={run.startedByName} />
            <MetaRow label="Started" value={relativeTime(run._creationTime)} />
            <MetaRow label="Turns" value={String(visibleTurns.length)} />
          </dl>
        </section>
        <section>
          <h3 className="mb-2 font-medium text-sm">Artifacts</h3>
          {artifacts.length === 0 ? (
            <p className="text-muted-foreground text-xs">No artifacts yet</p>
          ) : (
            <ul className="divide-y border">
              {artifacts.map((artifact) => (
                <li key={artifact._id}>
                  {artifact.url ? (
                    <Link
                      className="flex items-center gap-2 px-2.5 py-2 text-sm transition-colors hover:bg-accent/50"
                      href={artifact.url}
                      rel="noopener"
                      target="_blank"
                    >
                      <FileIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">
                        {artifact.displayName}
                      </span>
                      <DownloadSimpleIcon className="size-4" />
                    </Link>
                  ) : (
                    <span className="block px-2.5 py-2 text-muted-foreground text-sm">
                      {artifact.displayName}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right" title={value}>
        {value}
      </dd>
    </div>
  );
}
