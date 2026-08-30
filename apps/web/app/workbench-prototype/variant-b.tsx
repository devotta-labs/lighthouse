"use client";

import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { MemberMark, StatusDot, StatusPill } from "./atoms";
import {
  CURRENT_MEMBER,
  DAY,
  databaseById,
  formatRelative,
  harnessName,
  NOW,
  versionLabel,
  type WorkbenchRun,
} from "./fixture";
import { WorkbenchComposer } from "./workbench-composer";

type Filter = "all" | "mine" | "active";

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: "all", label: "All runs" },
  { key: "mine", label: "Mine" },
  { key: "active", label: "Active" },
];

const isActive = (run: WorkbenchRun) =>
  run.status === "running" || run.status === "idle";
const isMine = (run: WorkbenchRun) => run.member.name === CURRENT_MEMBER.name;

const applyFilter = (runs: WorkbenchRun[], filter: Filter) => {
  if (filter === "mine") {
    return runs.filter(isMine);
  }
  if (filter === "active") {
    return runs.filter(isActive);
  }
  return runs;
};

const dayBucket = (run: WorkbenchRun) => {
  const age = NOW - run.startedAt;
  if (age < DAY) {
    return "Today";
  }
  if (age < 2 * DAY) {
    return "Yesterday";
  }
  if (age < 7 * DAY) {
    return "Earlier this week";
  }
  return "Older";
};

const groupByDay = (runs: WorkbenchRun[]) => {
  const groups: Array<{ label: string; runs: WorkbenchRun[] }> = [];
  for (const run of runs) {
    const label = dayBucket(run);
    const group = groups.find((candidate) => candidate.label === label);
    if (group) {
      group.runs.push(run);
    } else {
      groups.push({ label, runs: [run] });
    }
  }
  return groups;
};

export function VariantB({ runs }: { runs: WorkbenchRun[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const visible = applyFilter(runs, filter);
  const counts: Record<Filter, number> = {
    active: runs.filter(isActive).length,
    all: runs.length,
    mine: runs.filter(isMine).length,
  };

  return (
    <div className="h-full min-h-0 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 pt-2 pb-16">
        <header className="flex items-end justify-between gap-4">
          <div>
            <h1 className="font-semibold text-lg">Workbench</h1>
            <p className="text-muted-foreground text-sm">
              A fresh DHIS2 for every question. Runs from every member are
              listed below.
            </p>
          </div>
          <ActivitySummary runs={runs} />
        </header>
        <WorkbenchComposer chipStyle="menus" className="shadow-sm" />
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-1 border-b">
            {FILTERS.map((candidate) => (
              <button
                className={cn(
                  "-mb-px border-b-2 px-3 py-2 text-xs transition-colors",
                  filter === candidate.key
                    ? "border-foreground font-medium text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
                key={candidate.key}
                onClick={() => setFilter(candidate.key)}
                type="button"
              >
                {candidate.label}
                <span className="ml-1.5 text-muted-foreground tabular-nums">
                  {counts[candidate.key]}
                </span>
              </button>
            ))}
          </div>
          {visible.length === 0 ? (
            <LedgerEmpty firstEver={runs.length === 0} />
          ) : (
            groupByDay(visible).map((group) => (
              <div className="flex flex-col gap-2" key={group.label}>
                <h3 className="font-medium text-[11px] text-muted-foreground uppercase tracking-wide">
                  {group.label}
                </h3>
                <ul className="divide-y border">
                  {group.runs.map((run) => (
                    <LedgerRow key={run.id} run={run} />
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}

function ActivitySummary({ runs }: { runs: WorkbenchRun[] }) {
  const running = runs.filter((run) => run.status === "running").length;
  const idle = runs.filter((run) => run.status === "idle").length;
  if (running + idle === 0) {
    return null;
  }
  return (
    <div className="flex shrink-0 items-center gap-3 text-muted-foreground text-xs">
      <span className="inline-flex items-center gap-1.5">
        <StatusDot status="running" />
        {running} running
      </span>
      <span className="inline-flex items-center gap-1.5">
        <StatusDot status="idle" />
        {idle} idle
      </span>
    </div>
  );
}

function LedgerRow({ run }: { run: WorkbenchRun }) {
  const database = databaseById(run.databaseId);
  return (
    <li className="flex cursor-pointer gap-3 px-3 py-2.5 transition-colors hover:bg-accent/40">
      <MemberMark className="mt-0.5" member={run.member} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-sm">{run.prompt}</p>
        <p className="mt-1 text-muted-foreground text-xs">
          {run.member.name} · DHIS2 {versionLabel(run.version)} ·{" "}
          {database.name} · {harnessName(run.harness)} · {run.turns}{" "}
          {run.turns === 1 ? "turn" : "turns"} · {run.artifacts}{" "}
          {run.artifacts === 1 ? "artifact" : "artifacts"}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <StatusPill status={run.status} />
        <span className="text-[11px] text-muted-foreground">
          {formatRelative(run.startedAt)}
        </span>
      </div>
    </li>
  );
}

function LedgerEmpty({ firstEver }: { firstEver: boolean }) {
  if (!firstEver) {
    return (
      <p className="py-10 text-center text-muted-foreground text-sm">
        No runs match this filter.
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-5 border border-dashed px-6 py-10 text-center">
      <div>
        <p className="font-medium text-sm">No workbench runs yet</p>
        <p className="mt-1 text-muted-foreground text-sm">
          Every member's runs show up here the moment they start.
        </p>
      </div>
      <ol className="grid w-full max-w-2xl grid-cols-3 gap-4 text-left text-xs">
        {[
          ["Pick an instance", "A DHIS2 version and a database from Settings."],
          ["Describe the task", "Free-form. Attach files with the + button."],
          ["Follow the run", "Reply while it's idle; collect the artifacts."],
        ].map(([title, body], index) => (
          <li className="flex gap-2" key={title}>
            <span className="font-semibold text-muted-foreground tabular-nums">
              {index + 1}
            </span>
            <span>
              <span className="block font-medium">{title}</span>
              <span className="text-muted-foreground">{body}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
