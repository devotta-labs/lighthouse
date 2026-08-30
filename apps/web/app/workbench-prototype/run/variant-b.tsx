"use client";

import { DotsThreeIcon, StopCircleIcon } from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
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
  turnsForStatus,
} from "./run-fixture";
import {
  ARTIFACT_ICONS,
  FailureMarker,
  PromptBubble,
  TurnBlocks,
} from "./transcript";

export function VariantB({ status }: { status: RunStatus }) {
  const turns = turnsForStatus(status);
  const artifacts = artifactsForStatus(status);
  const terminal = status === "ended" || status === "failed";

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto xl:pr-96">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8">
          {turns.map((turn, index) => (
            <div className="flex flex-col gap-6" key={turn.id}>
              <PromptBubble text={turn.prompt} />
              <TurnBlocks
                blocks={turn.blocks}
                streaming={index === turns.length - 1 && status === "running"}
              />
            </div>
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
        <div className="shrink-0 px-4 pb-4 xl:pr-96">
          <div className="mx-auto max-w-3xl">
            <FollowUpComposer status={status} />
          </div>
        </div>
      )}
      <aside className="absolute top-4 right-4 hidden max-h-[calc(100%-2rem)] w-80 flex-col gap-5 overflow-y-auto rounded-lg border bg-background p-4 shadow-sm xl:flex">
        <StatusCard status={status} />
        <section>
          <h3 className="mb-2 font-medium text-sm">Details</h3>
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
          <h3 className="mb-2 font-medium text-sm">Artifacts</h3>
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

function StatusCard({ status }: { status: RunStatus }) {
  const active = status === "running" || status === "idle";
  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <StatusPill status={status} />
        {active && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label="Run actions"
              render={<Button size="icon-sm" variant="ghost" />}
            >
              <DotsThreeIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() =>
                  toast.info("Would end the run and destroy the sandbox")
                }
                variant="destructive"
              >
                <StopCircleIcon />
                End run
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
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
