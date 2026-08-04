"use client";

import {
  ArrowCounterClockwiseIcon,
  ArrowSquareOutIcon,
  CaretDownIcon,
  FileIcon,
  ListMagnifyingGlassIcon,
  PlayIcon,
} from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { cn } from "@workspace/ui/lib/utils";
import Link from "next/link";
import { useState } from "react";

import {
  FEEDBACK_CATEGORY_LABELS,
  formatDate,
  formatDateTime,
  RunStatusPill,
  runDuration,
  useTicker,
  VerdictDot,
} from "@/components/dashboard-prototype/atoms";
import {
  type DashboardData,
  type DashboardRun,
  type JiraMeta,
  latestFinishedRun,
} from "@/components/dashboard-prototype/dashboard-data";
import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";
import {
  CHECK_VERDICT_LABELS,
  OVERALL_VERDICT_LABELS,
  TICKET_STATUS_LABELS,
  VERDICT_TEXT_STYLES,
} from "@/lib/triage/status";

const VERDICT_BANNER_STYLES: Record<string, string> = {
  needsHuman: "border-amber-500/30 bg-amber-500/5",
  notReproducible: "border-border bg-muted/40",
  reproduced: "border-emerald-500/30 bg-emerald-500/5",
};

function PaneSection({
  title,
  children,
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b px-4 py-3.5">
      {title && (
        <div className="mb-2.5 font-medium text-muted-foreground text-xs">
          {title}
        </div>
      )}
      {children}
    </div>
  );
}

function IdentityPane({
  data,
  jiraMeta,
}: {
  data: DashboardData;
  jiraMeta: JiraMeta | undefined;
}) {
  const latest = data.runs.at(0);
  const isLive =
    latest !== undefined &&
    (latest.status === "queued" ||
      latest.status === "running" ||
      latest.status === "cancelling");
  const feedback = data.runs.flatMap((run) => run.feedback);
  return (
    <aside className="flex w-full shrink-0 flex-col overflow-y-auto border-b bg-muted/20 lg:w-72 lg:border-r lg:border-b-0">
      <PaneSection>
        <div className="font-mono text-muted-foreground text-xs">
          {data.ticket.jiraKey}
        </div>
        <h1 className="mt-1.5 font-semibold text-sm leading-snug">
          {data.ticket.summary}
        </h1>
        <div className="mt-2.5 flex items-center gap-1.5 text-xs">
          <span className="size-2 rounded-full bg-foreground/70" />
          <span className="font-medium">
            {TICKET_STATUS_LABELS[data.ticket.status]}
          </span>
        </div>
      </PaneSection>
      <PaneSection title="Actions">
        <div className="space-y-2">
          {isLive ? (
            <Button className="w-full" size="sm" variant="destructive">
              Cancel active run
            </Button>
          ) : (
            <Button className="w-full" size="sm">
              {data.runs.length > 0 ? (
                <ArrowCounterClockwiseIcon />
              ) : (
                <PlayIcon />
              )}
              {data.runs.length > 0 ? "Re-run triage" : "Start triage"}
              <CaretDownIcon className="text-primary-foreground/60" />
            </Button>
          )}
          <Button
            className="w-full"
            nativeButton={false}
            render={
              <a
                href={data.ticket.jiraUrl}
                rel="noopener noreferrer"
                target="_blank"
              />
            }
            size="sm"
            variant="outline"
          >
            <ArrowSquareOutIcon />
            Open in Jira
          </Button>
        </div>
      </PaneSection>
      <PaneSection title="Jira">
        <div className="space-y-2">
          <MetaRow label="Status" value={jiraMeta?.status ?? "…"} />
          <MetaRow label="Type" value={data.ticket.issueType ?? "—"} />
          <MetaRow label="Reporter" value={jiraMeta?.reporter ?? "…"} />
          <MetaRow
            label="Created"
            value={jiraMeta ? formatDate(jiraMeta.createdAt) : "…"}
          />
          <MetaRow
            label="Affects"
            value={
              jiraMeta && jiraMeta.affectedVersions.length > 0
                ? jiraMeta.affectedVersions.join(", ")
                : "—"
            }
          />
        </div>
      </PaneSection>
      {feedback.length > 0 && (
        <PaneSection title="Harness feedback">
          <div className="space-y-3">
            {feedback.map((entry) => (
              <PaneFeedback entry={entry} key={entry._id} />
            ))}
          </div>
        </PaneSection>
      )}
    </aside>
  );
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-2 text-xs">
      <span className="w-16 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 font-medium">{value}</span>
    </div>
  );
}

function PaneFeedback({ entry }: { entry: DashboardRun["feedback"][number] }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      className="block w-full text-left"
      onClick={() => setOpen((value) => !value)}
      type="button"
    >
      <span className="font-medium text-[10px] text-muted-foreground uppercase tracking-wide">
        {FEEDBACK_CATEGORY_LABELS[entry.category]}
      </span>
      <span className="mt-0.5 block text-xs leading-snug">{entry.summary}</span>
      {open && (
        <span className="mt-1.5 block whitespace-pre-wrap break-words text-muted-foreground text-xs leading-relaxed">
          {entry.detail}
        </span>
      )}
    </button>
  );
}

function VerdictBanner({ run, stale }: { run: DashboardRun; stale: boolean }) {
  const result = run.result;
  if (!result) {
    return null;
  }
  return (
    <div
      className={cn(
        "rounded-lg border px-4 py-3",
        VERDICT_BANNER_STYLES[result.overallVerdict]
      )}
    >
      <div className="flex items-center gap-2">
        <VerdictDot verdict={result.overallVerdict} />
        <span
          className={cn(
            "font-semibold text-sm",
            VERDICT_TEXT_STYLES[result.overallVerdict]
          )}
        >
          {OVERALL_VERDICT_LABELS[result.overallVerdict]}
        </span>
        {stale && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
            previous run
            {run.finishedAt ? ` · ${formatDateTime(run.finishedAt)}` : null}
          </span>
        )}
        <Button
          className="ml-auto"
          nativeButton={false}
          render={<Link href={`/triage/runs/${run._id}`} />}
          size="xs"
          variant="ghost"
        >
          <ListMagnifyingGlassIcon />
          Transcript
        </Button>
      </div>
      <p className="mt-2 break-words text-muted-foreground text-sm leading-relaxed">
        {result.summary}
      </p>
    </div>
  );
}

function LiveBanner({ run }: { run: DashboardRun }) {
  const now = useTicker(true);
  return (
    <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 px-4 py-3">
      <div className="flex items-center gap-2.5">
        <RunStatusPill status={run.status} />
        {run.harness && (
          <span className="flex items-center gap-1.5 text-muted-foreground text-xs">
            <HarnessIcon className="size-3.5" provider={run.harness} />
            {HARNESS_LABELS[run.harness]}
          </span>
        )}
        <span className="font-medium text-xs tabular-nums">
          {runDuration(run, now) ?? "Waiting to start"}
        </span>
        <Button
          className="ml-auto"
          nativeButton={false}
          render={<Link href={`/triage/runs/${run._id}`} />}
          size="xs"
        >
          Follow live
        </Button>
      </div>
    </div>
  );
}

function FailedBanner({ run }: { run: DashboardRun }) {
  return (
    <div className="rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3">
      <div className="flex items-center gap-2.5">
        <RunStatusPill status="failed" />
        <span className="text-muted-foreground text-xs tabular-nums">
          {run.finishedAt ? formatDateTime(run.finishedAt) : null}
        </span>
        <Button className="ml-auto" size="xs">
          <ArrowCounterClockwiseIcon />
          Re-run
        </Button>
      </div>
      <p className="mt-2 break-words font-mono text-red-600 text-xs leading-relaxed dark:text-red-500">
        {run.error ?? "The run failed without reporting an error."}
      </p>
    </div>
  );
}

function MatrixHero({ run }: { run: DashboardRun }) {
  const checks = run.result?.checks ?? [];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
      {checks.map((check) => (
        <MatrixCell check={check} key={check.dhis2Version} />
      ))}
    </div>
  );
}

function MatrixCell({
  check,
}: {
  check: NonNullable<DashboardRun["result"]>["checks"][number];
}) {
  const [open, setOpen] = useState(false);
  return (
    <button
      className="flex flex-col rounded-lg border bg-card p-3.5 text-left transition-colors hover:border-muted-foreground/30"
      onClick={() => setOpen((value) => !value)}
      type="button"
    >
      <div className="flex w-full items-center gap-2">
        <span className="font-mono font-semibold text-sm">
          {check.dhis2Version}
        </span>
        <VerdictDot className="ml-auto size-2.5" verdict={check.verdict} />
      </div>
      <div
        className={cn(
          "mt-1 font-medium text-xs",
          VERDICT_TEXT_STYLES[check.verdict]
        )}
      >
        {CHECK_VERDICT_LABELS[check.verdict]}
      </div>
      {check.apps.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {check.apps.map((app) => (
            <span
              className="rounded-md bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
              key={`${app.id}@${app.version}`}
            >
              {app.id}@{app.version}
            </span>
          ))}
        </div>
      )}
      {open && check.details.trim().length > 0 && (
        <p className="mt-2 whitespace-pre-wrap break-words border-t pt-2 text-muted-foreground text-xs leading-relaxed">
          {check.details}
        </p>
      )}
    </button>
  );
}

function RunFilmstrip({ runs }: { runs: DashboardRun[] }) {
  const now = useTicker(runs.some((run) => run.status === "running"));
  const total = runs.length;
  return (
    <div className="flex gap-3 overflow-x-auto pb-1">
      {runs.map((run, index) => (
        <Link
          className="w-52 shrink-0 rounded-lg border bg-card p-3 transition-colors hover:border-muted-foreground/30"
          href={`/triage/runs/${run._id}`}
          key={run._id}
        >
          <div className="flex items-center gap-2">
            <span className="font-mono text-muted-foreground text-xs">
              #{total - index}
            </span>
            {run.harness && (
              <HarnessIcon className="size-3.5" provider={run.harness} />
            )}
            <span className="ml-auto text-muted-foreground text-xs tabular-nums">
              {runDuration(run, now) ?? "—"}
            </span>
          </div>
          <div className="mt-2">
            {run.result ? (
              <span
                className={cn(
                  "flex items-center gap-1.5 font-medium text-xs",
                  VERDICT_TEXT_STYLES[run.result.overallVerdict]
                )}
              >
                <VerdictDot verdict={run.result.overallVerdict} />
                {OVERALL_VERDICT_LABELS[run.result.overallVerdict]}
              </span>
            ) : (
              <RunStatusPill status={run.status} />
            )}
          </div>
          <div className="mt-1.5 text-muted-foreground text-xs tabular-nums">
            {formatDateTime(run.startedAt ?? run._creationTime)}
          </div>
        </Link>
      ))}
    </div>
  );
}

function ArtifactStrip({ run }: { run: DashboardRun | undefined }) {
  const artifacts = run?.artifacts ?? [];
  if (artifacts.length === 0) {
    return null;
  }
  return (
    <div className="flex flex-wrap gap-3">
      {artifacts.map((artifact) =>
        artifact.url === null ? null : artifact.fileType.startsWith(
            "image/"
          ) ? (
          <a
            className="group w-44"
            href={artifact.url}
            key={artifact._id}
            rel="noopener noreferrer"
            target="_blank"
          >
            <img
              alt={artifact.displayName}
              className="h-28 w-full rounded-md border bg-muted object-cover transition-opacity group-hover:opacity-90"
              src={artifact.url}
            />
            <div className="mt-1 truncate text-muted-foreground text-xs">
              {artifact.displayName}
            </div>
          </a>
        ) : (
          <a
            className="flex items-center gap-2 self-start rounded-md border px-2.5 py-1.5 text-xs transition-colors hover:bg-muted/40"
            download={artifact.fileName}
            href={artifact.url}
            key={artifact._id}
            rel="noopener noreferrer"
            target="_blank"
          >
            <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="max-w-48 truncate">{artifact.displayName}</span>
          </a>
        )
      )}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-medium text-muted-foreground text-xs">{children}</div>
  );
}

export function VariantB({
  data,
  jiraMeta,
}: {
  data: DashboardData;
  jiraMeta: JiraMeta | undefined;
}) {
  const latest = data.runs.at(0);
  const finished = latestFinishedRun(data.runs);
  const isLive =
    latest !== undefined &&
    (latest.status === "queued" ||
      latest.status === "running" ||
      latest.status === "cancelling");
  const isFailed = latest?.status === "failed";

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <IdentityPane data={data} jiraMeta={jiraMeta} />
      <div className="min-w-0 flex-1 lg:overflow-y-auto">
        <div className="space-y-5 p-4 pb-24 lg:p-6">
          {latest === undefined && (
            <div className="flex flex-col items-center rounded-lg border border-dashed px-4 py-14 text-center">
              <p className="font-medium text-sm">No triage runs yet</p>
              <p className="mt-1 max-w-sm text-muted-foreground text-xs leading-relaxed">
                Start a run from the actions pane to have an agent attempt to
                reproduce this ticket.
              </p>
            </div>
          )}
          {isLive && latest && <LiveBanner run={latest} />}
          {isFailed && latest && <FailedBanner run={latest} />}
          {finished && (
            <VerdictBanner run={finished} stale={isLive || isFailed} />
          )}
          {finished && (
            <section className="space-y-2.5">
              <SectionLabel>
                Reproduction status
                {(isLive || isFailed) && " · previous run"}
              </SectionLabel>
              <MatrixHero run={finished} />
            </section>
          )}
          {finished && finished.artifacts.length > 0 && (
            <section className="space-y-2.5">
              <SectionLabel>Artifacts</SectionLabel>
              <ArtifactStrip run={finished} />
            </section>
          )}
          {data.runs.length > 0 && (
            <section className="space-y-2.5">
              <SectionLabel>Runs</SectionLabel>
              <RunFilmstrip runs={data.runs} />
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
