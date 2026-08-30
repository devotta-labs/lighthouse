"use client";

import { StopCircleIcon } from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import { toast } from "sonner";
import { MemberMark, StatusPill } from "../atoms";
import {
  databaseById,
  formatRelative,
  harnessName,
  type RunStatus,
  STATUS_LABEL,
  versionLabel,
} from "../fixture";
import { FollowUpComposer } from "./follow-up-composer";
import {
  artifactsForStatus,
  FAILURE_MESSAGE,
  RUN,
  type RunTurn,
  turnsForStatus,
} from "./run-fixture";
import { ARTIFACT_ICONS, FailureMarker, TurnBlocks } from "./transcript";

export function VariantB({ status }: { status: RunStatus }) {
  const turns = turnsForStatus(status);
  const artifacts = artifactsForStatus(status);
  const terminal = status === "ended" || status === "failed";

  return (
    <div className="flex h-full min-h-0">
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-8">
            {turns.map((turn, index) => (
              <TurnSection
                key={turn.id}
                number={index + 1}
                streaming={index === turns.length - 1 && status === "running"}
                turn={turn}
              />
            ))}
            {status === "failed" && <FailureMarker text={FAILURE_MESSAGE} />}
            {status === "ended" && (
              <p className="border-t pt-4 text-center text-muted-foreground text-xs">
                Run ended — the sandbox was destroyed
              </p>
            )}
          </div>
        </div>
        {!terminal && (
          <div className="shrink-0 px-4 pb-4">
            <div className="mx-auto max-w-3xl">
              <FollowUpComposer status={status} />
            </div>
          </div>
        )}
      </section>
      <aside className="flex w-80 shrink-0 flex-col gap-6 overflow-y-auto border-l p-4">
        <StatusCard status={status} />
        <section>
          <h3 className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wide">
            Details
          </h3>
          <dl className="space-y-2 text-sm">
            <MetaRow label="Version" value={versionLabel(RUN.version)} />
            <MetaRow
              label="Database"
              value={databaseById(RUN.databaseId).name}
            />
            <MetaRow label="Harness" value={harnessName(RUN.harness)} />
            <dt className="sr-only">Started by</dt>
            <dd className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground">Started by</span>
              <span className="flex items-center gap-1.5">
                <MemberMark className="size-5 text-[9px]" member={RUN.member} />
                {RUN.member.name}
              </span>
            </dd>
            <MetaRow label="Started" value={formatRelative(RUN.startedAt)} />
            <MetaRow label="Turns" value={String(turns.length)} />
          </dl>
        </section>
        <section>
          <h3 className="mb-2 font-medium text-muted-foreground text-xs uppercase tracking-wide">
            Artifacts
          </h3>
          {artifacts.length === 0 ? (
            <p className="text-muted-foreground text-xs">No artifacts yet</p>
          ) : (
            <ul className="divide-y border">
              {artifacts.map((artifact) => {
                const RowIcon = ARTIFACT_ICONS[artifact.kind];
                return (
                  <li key={artifact.id}>
                    <button
                      className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent/50"
                      type="button"
                    >
                      <RowIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">
                        {artifact.name}
                      </span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">
                        turn {artifact.turn} · {artifact.size}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

function TurnSection({
  turn,
  number,
  streaming,
}: {
  turn: RunTurn;
  number: number;
  streaming: boolean;
}) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-3">
        <span className="shrink-0 font-medium text-muted-foreground text-xs uppercase tracking-wide">
          Turn {number}
        </span>
        <span className="h-px flex-1 bg-border" />
        <span className="shrink-0 text-muted-foreground text-xs">
          {formatRelative(turn.startedAt)}
          {turn.workedFor === null ? "" : ` · worked for ${turn.workedFor}`}
        </span>
      </div>
      <blockquote className="mb-4 border-l-2 pl-3 text-sm leading-relaxed">
        {turn.prompt}
      </blockquote>
      <TurnBlocks blocks={turn.blocks} streaming={streaming} />
    </section>
  );
}

function StatusCard({ status }: { status: RunStatus }) {
  const active = status === "running" || status === "idle";
  return (
    <section
      className={cn(
        "border p-3",
        status === "failed" && "border-red-500/30 bg-red-500/5"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <StatusPill status={status} />
        {active && (
          <Button
            onClick={() =>
              toast.info("Would end the run and destroy the sandbox")
            }
            size="sm"
            variant="ghost"
          >
            <StopCircleIcon className="size-4" />
            End run
          </Button>
        )}
      </div>
      <p className="mt-2 text-muted-foreground text-xs leading-relaxed">
        {STATUS_DESCRIPTION[status]}
      </p>
      {!active && (
        <Button
          className="mt-3 w-full"
          onClick={() =>
            toast.info("Would open the Workbench with this prompt prefilled")
          }
          size="sm"
          variant="outline"
        >
          Start a new run
        </Button>
      )}
    </section>
  );
}

const STATUS_DESCRIPTION: Record<RunStatus, string> = {
  ended: "The sandbox was destroyed. The transcript and artifacts remain.",
  failed:
    "The sandbox crashed and was destroyed. The transcript and artifacts remain.",
  idle: "The sandbox is kept for follow-ups. It stops after 30 minutes idle and resumes on the next turn.",
  running: `${STATUS_LABEL.running} — the agent is working on the latest turn.`,
};

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="sr-only">{label}</dt>
      <dd className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground">{label}</span>
        <span className="truncate">{value}</span>
      </dd>
    </>
  );
}
