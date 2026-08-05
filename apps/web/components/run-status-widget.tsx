"use client";

import { convexAction, convexQuery } from "@convex-dev/react-query";
import {
  ArrowRightIcon,
  ClockIcon,
  FileIcon,
  PlayIcon,
  PulseIcon,
  ToolboxIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Doc } from "@workspace/backend/convex/_generated/dataModel";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import Link from "next/link";
import { useEffect, useState } from "react";

import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import { formatDuration } from "@/lib/format-duration";
import { RUN_STATUS_LABELS, RUN_STATUS_STYLES } from "@/lib/triage/status";

const formatDateTime = (value: number) =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
  });

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function useTicker(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) {
      return;
    }
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [active]);
  return now;
}

function WidgetRow({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="text-muted-foreground [&_svg]:size-3.5">{icon}</span>
      <span className="text-muted-foreground">{label}</span>
      <span className="ml-auto font-medium tabular-nums">{children}</span>
    </div>
  );
}

function ArtifactSection({ run }: { run: Doc<"triageRuns"> }) {
  const { data: artifacts } = useQuery(
    convexQuery(api.runs.artifactsForRun, { runId: run._id })
  );

  if (!artifacts || artifacts.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2 border-t px-3 py-2.5">
      <div className="flex items-center text-muted-foreground text-xs">
        Artifacts
        <span className="ml-auto tabular-nums">{artifacts.length}</span>
      </div>
      <div className="max-h-56 space-y-2 overflow-y-auto">
        {artifacts.map((artifact) =>
          artifact.url === null ? null : artifact.fileType.startsWith(
              "image/"
            ) ? (
            <a
              className="block"
              href={artifact.url}
              key={artifact._id}
              rel="noopener noreferrer"
              target="_blank"
            >
              <img
                alt={artifact.displayName}
                className="h-24 w-full rounded-md border bg-card object-cover"
                src={artifact.url}
              />
              <div className="mt-1 truncate text-muted-foreground text-xs">
                {artifact.displayName}
              </div>
            </a>
          ) : (
            <a
              className="flex items-center gap-2 rounded-md border bg-card px-2 py-1.5 text-xs hover:border-muted-foreground/30"
              download={artifact.fileName}
              href={artifact.url}
              key={artifact._id}
              rel="noopener noreferrer"
              target="_blank"
            >
              <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 truncate">{artifact.displayName}</span>
            </a>
          )
        )}
      </div>
    </div>
  );
}

function TicketRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 text-xs">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="ml-auto min-w-0 text-right font-medium">{children}</span>
    </div>
  );
}

function TicketSection({ jiraKey }: { jiraKey: string }) {
  const { data: details } = useQuery({
    ...convexAction(api.jira.issueMetadata, { jiraKey }),
    staleTime: 5 * 60 * 1000,
  });

  return (
    <div className="space-y-2 border-t px-3 py-2.5">
      <div className="font-medium text-muted-foreground text-xs">Ticket</div>
      <div className="space-y-1.5">
        <TicketRow label="Reporter">{details?.reporter ?? "—"}</TicketRow>
        <TicketRow label="Created">
          {details?.createdAt ? formatDate(details.createdAt) : "—"}
        </TicketRow>
        <TicketRow label="Issue type">{details?.issueType ?? "—"}</TicketRow>
        <TicketRow label="Jira status">{details?.status ?? "—"}</TicketRow>
        <TicketRow label="Affected versions">
          {details?.affectedVersions.join(", ") || "—"}
        </TicketRow>
      </div>
    </div>
  );
}

export function RunStatusWidget({
  run,
  jiraKey,
  lastActivityAt,
  dashboardHref,
  className,
}: {
  run: Doc<"triageRuns">;
  jiraKey: string | null;
  lastActivityAt: number | null;
  dashboardHref: string;
  className?: string;
}) {
  const isLive =
    run.status === "queued" ||
    run.status === "running" ||
    run.status === "cancelling";
  const isFinished = run.status === "succeeded" || run.status === "failed";
  const now = useTicker(isLive);
  const elapsed =
    run.startedAt === undefined
      ? null
      : (run.finishedAt ?? now) - run.startedAt;

  return (
    <div
      className={cn(
        "w-72 rounded-xl border bg-background/90 shadow-sm backdrop-blur",
        className
      )}
      data-slot="run-status-widget"
    >
      <div className="flex items-center justify-between px-3 py-2.5">
        <span className="font-medium text-muted-foreground text-xs">Run</span>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 font-medium text-xs",
            RUN_STATUS_STYLES[run.status]
          )}
        >
          {RUN_STATUS_LABELS[run.status]}
        </span>
      </div>

      <div className="space-y-1.5 border-t px-3 py-2.5">
        {run.harness && (
          <WidgetRow icon={<ToolboxIcon />} label="Harness">
            <span className="inline-flex items-center gap-1.5">
              <HarnessIcon className="size-3.5" provider={run.harness} />
              {HARNESS_LABELS[run.harness]}
            </span>
          </WidgetRow>
        )}
        <WidgetRow
          icon={<ClockIcon />}
          label={run.finishedAt === undefined ? "Elapsed" : "Duration"}
        >
          {elapsed === null ? "—" : formatDuration(elapsed)}
        </WidgetRow>
        <WidgetRow icon={<PlayIcon />} label="Started at">
          {run.startedAt === undefined ? "—" : formatDateTime(run.startedAt)}
        </WidgetRow>
        <WidgetRow icon={<PulseIcon />} label="Last activity at">
          {lastActivityAt === null ? "—" : formatDateTime(lastActivityAt)}
        </WidgetRow>
      </div>

      {jiraKey !== null && <TicketSection jiraKey={jiraKey} />}

      {run.error !== undefined && (
        <div className="flex items-start gap-2 border-t px-3 py-2.5 text-red-600 text-xs">
          <WarningCircleIcon className="mt-0.5 size-3.5 shrink-0" />
          <span className="min-w-0 break-words">{run.error}</span>
        </div>
      )}

      <ArtifactSection run={run} />

      {isFinished && (
        <div className="border-t px-3 py-2.5">
          <Button
            className="w-full"
            nativeButton={false}
            render={<Link href={dashboardHref} />}
            size="sm"
            variant="secondary"
          >
            See results
            <ArrowRightIcon />
          </Button>
        </div>
      )}
    </div>
  );
}
