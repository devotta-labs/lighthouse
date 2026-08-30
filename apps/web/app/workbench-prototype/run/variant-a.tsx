"use client";

import { CheckCircleIcon, StopCircleIcon } from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker";
import { cn } from "@workspace/ui/lib/utils";
import { toast } from "sonner";
import { MemberMark, StatusDot, StatusPill } from "../atoms";
import {
  databaseById,
  formatRelative,
  harnessName,
  RUNS,
  type RunStatus,
  versionLabel,
} from "../fixture";
import { FollowUpComposer } from "./follow-up-composer";
import {
  artifactsForStatus,
  FAILURE_MESSAGE,
  RUN,
  turnsForStatus,
} from "./run-fixture";
import {
  ArtifactChip,
  FailureMarker,
  PromptBubble,
  TurnBlocks,
} from "./transcript";

export function VariantA({ status }: { status: RunStatus }) {
  const turns = turnsForStatus(status);
  const artifacts = artifactsForStatus(status);
  const database = databaseById(RUN.databaseId);
  const railRuns = RUNS.map((run) =>
    run.id === RUN.id ? { ...run, member: RUN.member, status } : run
  );

  return (
    <div className="flex h-full min-h-0">
      <aside className="hidden w-72 shrink-0 flex-col border-r lg:flex">
        <div className="flex h-11 shrink-0 items-center border-b px-3">
          <span className="font-medium text-sm">Runs</span>
        </div>
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
          {railRuns.map((run) => (
            <li
              className={cn(
                "cursor-pointer px-3 py-2.5 transition-colors hover:bg-accent/40",
                run.id === RUN.id && "bg-accent/60"
              )}
              key={run.id}
            >
              <div className="flex items-center gap-2">
                <StatusDot status={run.status} />
                <span className="truncate text-sm">{run.prompt}</span>
              </div>
              <div className="mt-0.5 truncate pl-3.5 text-[11px] text-muted-foreground">
                {run.member.initials} · {versionLabel(run.version)} ·{" "}
                {formatRelative(run.startedAt)}
              </div>
            </li>
          ))}
        </ul>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-11 shrink-0 items-center gap-3 border-b px-4">
          <StatusPill status={status} />
          <span className="min-w-0 flex-1 truncate font-medium text-sm">
            {turns[0]?.prompt}
          </span>
          <span className="hidden shrink-0 text-muted-foreground text-xs xl:inline">
            {versionLabel(RUN.version)} · {database.name} ·{" "}
            {harnessName(RUN.harness)}
          </span>
          <span className="shrink-0 text-muted-foreground text-xs">
            {formatRelative(RUN.startedAt)}
          </span>
          <MemberMark member={RUN.member} />
          {(status === "running" || status === "idle") && (
            <Button
              onClick={() =>
                toast.info("Would end the run and destroy the sandbox")
              }
              size="sm"
              variant="ghost"
            >
              <StopCircleIcon className="size-4" />
              End
            </Button>
          )}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8">
            {turns.map((turn, index) => {
              const last = index === turns.length - 1;
              const turnArtifacts = artifacts.filter(
                (artifact) => artifact.turn === index + 1
              );
              return (
                <div className="flex flex-col gap-6" key={turn.id}>
                  <PromptBubble text={turn.prompt} />
                  <TurnBlocks
                    blocks={turn.blocks}
                    streaming={last && status === "running"}
                  />
                  {turnArtifacts.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {turnArtifacts.map((artifact) => (
                        <ArtifactChip artifact={artifact} key={artifact.id} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {status === "failed" && <FailureMarker text={FAILURE_MESSAGE} />}
            {status === "ended" && (
              <Marker variant="separator">
                <MarkerIcon>
                  <CheckCircleIcon className="text-muted-foreground" />
                </MarkerIcon>
                <MarkerContent>
                  Run ended {formatRelative(RUN.startedAt)} — the sandbox was
                  destroyed
                </MarkerContent>
              </Marker>
            )}
          </div>
        </div>
        <div className="shrink-0 px-4 pb-4">
          <div className="mx-auto max-w-3xl">
            {status === "running" || status === "idle" ? (
              <FollowUpComposer status={status} />
            ) : (
              <TerminalBar status={status} />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function TerminalBar({ status }: { status: RunStatus }) {
  const failed = status === "failed";
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 border px-4 py-3",
        failed ? "border-red-500/30 bg-red-500/5" : "bg-muted/40"
      )}
    >
      <p
        className={cn(
          "text-sm",
          failed ? "text-red-600" : "text-muted-foreground"
        )}
      >
        {failed
          ? "This run failed and its sandbox is gone."
          : "This run has ended and its sandbox is gone."}
      </p>
      <Button
        onClick={() =>
          toast.info("Would open the Workbench with this prompt prefilled")
        }
        size="sm"
        variant="outline"
      >
        Start a new run
      </Button>
    </div>
  );
}
