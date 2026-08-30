"use client";

import { CaretRightIcon, StopCircleIcon } from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { toast } from "sonner";
import { MemberMark, StatusPill } from "../atoms";
import {
  databaseById,
  formatRelative,
  harnessName,
  type RunStatus,
  versionLabel,
} from "../fixture";
import { FollowUpComposer } from "./follow-up-composer";
import {
  artifactsForStatus,
  FAILURE_MESSAGE,
  RUN,
  type RunArtifact,
  type RunTurn,
  turnsForStatus,
} from "./run-fixture";
import {
  ArtifactChip,
  FailureMarker,
  PromptBubble,
  TurnBlocks,
} from "./transcript";

export function VariantC({ status }: { status: RunStatus }) {
  const turns = turnsForStatus(status);
  const artifacts = artifactsForStatus(status);
  const database = databaseById(RUN.databaseId);
  const terminal = status === "ended" || status === "failed";

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8">
        <header className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-4">
            <h1 className="font-semibold text-lg leading-snug">
              {turns[0]?.prompt}
            </h1>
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
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-muted-foreground text-xs">
            <StatusPill status={status} />
            <span className="flex items-center gap-1.5">
              <MemberMark className="size-5 text-[9px]" member={RUN.member} />
              {RUN.member.name}
            </span>
            <span>{formatRelative(RUN.startedAt)}</span>
            <span>
              {versionLabel(RUN.version)} · {database.name} ·{" "}
              {harnessName(RUN.harness)}
            </span>
          </div>
          {terminal && (
            <p
              className={cn(
                "border px-3 py-2 text-xs",
                status === "failed"
                  ? "border-red-500/30 bg-red-500/5 text-red-600"
                  : "bg-muted/40 text-muted-foreground"
              )}
            >
              {status === "failed"
                ? "This run failed and its sandbox is gone — the transcript below is the archive."
                : "This run has ended and its sandbox is gone — the transcript below is the archive."}
            </p>
          )}
          {artifacts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {artifacts.map((artifact) => (
                <ArtifactChip artifact={artifact} key={artifact.id} />
              ))}
            </div>
          )}
        </header>
        <div className="divide-y border">
          {turns.map((turn, index) => (
            <TurnRow
              artifacts={artifacts.filter(
                (artifact) => artifact.turn === index + 1
              )}
              defaultOpen={index === turns.length - 1}
              failed={status === "failed" && index === turns.length - 1}
              key={turn.id}
              number={index + 1}
              streaming={index === turns.length - 1 && status === "running"}
              turn={turn}
            />
          ))}
        </div>
        {terminal ? (
          <div className="flex items-center justify-end">
            <Button
              onClick={() =>
                toast.info(
                  "Would open the Workbench with this prompt prefilled"
                )
              }
              size="sm"
              variant="outline"
            >
              Start a new run
            </Button>
          </div>
        ) : (
          <FollowUpComposer status={status} />
        )}
      </div>
    </div>
  );
}

function TurnRow({
  turn,
  number,
  defaultOpen,
  streaming,
  failed,
  artifacts,
}: {
  turn: RunTurn;
  number: number;
  defaultOpen: boolean;
  streaming: boolean;
  failed: boolean;
  artifacts: RunArtifact[];
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section>
      <button
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-accent/40"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <CaretRightIcon
          className={cn(
            "size-3 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-90"
          )}
        />
        <span className="shrink-0 font-medium text-muted-foreground text-xs tabular-nums">
          {number}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm">{turn.prompt}</span>
        <span
          className={cn(
            "shrink-0 text-[11px] text-muted-foreground",
            streaming && "shimmer",
            failed && "text-red-600"
          )}
        >
          {workedLabel({ failed, streaming, turn })}
          {artifacts.length > 0 &&
            ` · ${artifacts.length} artifact${artifacts.length === 1 ? "" : "s"}`}
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-4 px-4 pt-1 pb-4">
          <PromptBubble text={turn.prompt} />
          <TurnBlocks blocks={turn.blocks} streaming={streaming} />
          {failed && <FailureMarker text={FAILURE_MESSAGE} />}
          {artifacts.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {artifacts.map((artifact) => (
                <ArtifactChip artifact={artifact} key={artifact.id} />
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function workedLabel({
  turn,
  streaming,
  failed,
}: {
  turn: RunTurn;
  streaming: boolean;
  failed: boolean;
}) {
  if (streaming) {
    return "working…";
  }
  if (failed) {
    return "failed";
  }
  return turn.workedFor === null ? "" : `worked for ${turn.workedFor}`;
}
