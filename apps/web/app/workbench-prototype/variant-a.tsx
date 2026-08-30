"use client";

import { TerminalWindowIcon } from "@phosphor-icons/react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { firstName, MemberMark, StatusPill } from "./atoms";
import {
  databaseById,
  formatRelative,
  SUGGESTIONS,
  versionLabel,
  type WorkbenchRun,
} from "./fixture";
import { WorkbenchComposer } from "./workbench-composer";

export function VariantA({ runs }: { runs: WorkbenchRun[] }) {
  const [seed, setSeed] = useState<string>("");
  const empty = runs.length === 0;

  return (
    <div className="h-full min-h-0 overflow-y-auto">
      <div
        className={cn(
          "mx-auto flex w-full max-w-3xl flex-col gap-8 px-2",
          empty ? "min-h-full justify-center pb-24" : "pt-12 pb-16"
        )}
      >
        <div className="flex flex-col items-center gap-2 text-center">
          <TerminalWindowIcon
            className="size-8 text-muted-foreground"
            weight="duotone"
          />
          <h1 className="font-semibold text-2xl tracking-tight">
            What should we try in DHIS2?
          </h1>
          <p className="max-w-md text-muted-foreground text-sm">
            Pick a version and a database, describe the task, and the agent gets
            a fresh instance to work in.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <WorkbenchComposer
            autoFocus
            chipStyle="toggles"
            className="shadow-sm"
            defaultText={seed}
            key={seed}
          />
          {empty && (
            <div className="flex flex-wrap justify-center gap-1.5">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  className="border px-2.5 py-1 text-muted-foreground text-xs transition-colors hover:border-foreground/40 hover:text-foreground"
                  key={suggestion}
                  onClick={() => setSeed(suggestion)}
                  type="button"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}
        </div>
        {!empty && <RecentRuns runs={runs} />}
      </div>
    </div>
  );
}

function RecentRuns({ runs }: { runs: WorkbenchRun[] }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <h2 className="font-medium text-sm">Recent runs</h2>
        <span className="text-muted-foreground text-xs">
          {runs.length} runs · every member
        </span>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-full">Prompt</TableHead>
            <TableHead>Instance</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Who</TableHead>
            <TableHead className="text-right">Started</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {runs.map((run) => {
            const database = databaseById(run.databaseId);
            return (
              <TableRow className="cursor-pointer" key={run.id}>
                <TableCell className="w-full max-w-0">
                  <span className="block truncate text-sm">{run.prompt}</span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-muted-foreground text-xs">
                  {versionLabel(run.version)} · {database.name}
                </TableCell>
                <TableCell>
                  <StatusPill status={run.status} />
                </TableCell>
                <TableCell className="whitespace-nowrap text-xs">
                  <span className="inline-flex items-center gap-1.5">
                    <MemberMark className="size-5" member={run.member} />
                    {firstName(run.member)}
                  </span>
                </TableCell>
                <TableCell className="whitespace-nowrap text-right text-muted-foreground text-xs">
                  {formatRelative(run.startedAt)}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </section>
  );
}
