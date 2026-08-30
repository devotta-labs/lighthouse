"use client";

import { MagnifyingGlassIcon, TerminalWindowIcon } from "@phosphor-icons/react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@workspace/ui/components/input-group";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { StatusDot } from "./atoms";
import {
  CURRENT_MEMBER,
  formatRelative,
  versionLabel,
  type WorkbenchRun,
} from "./fixture";
import { WorkbenchComposer } from "./workbench-composer";

export function VariantC({ runs }: { runs: WorkbenchRun[] }) {
  const [query, setQuery] = useState("");
  const [mine, setMine] = useState(false);
  const needle = query.trim().toLowerCase();
  const visible = runs.filter(
    (run) =>
      (!mine || run.member.name === CURRENT_MEMBER.name) &&
      (needle.length === 0 || run.prompt.toLowerCase().includes(needle))
  );

  return (
    <div className="flex h-full min-h-0">
      <aside className="flex w-72 shrink-0 flex-col border-r">
        <div className="flex h-11 shrink-0 items-center justify-between border-b px-3">
          <span className="font-medium text-sm">Runs</span>
          <div className="flex text-xs">
            {[
              { label: "Everyone", value: false },
              { label: "Mine", value: true },
            ].map((option) => (
              <button
                className={cn(
                  "px-2 py-0.5 transition-colors",
                  mine === option.value
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                )}
                key={option.label}
                onClick={() => setMine(option.value)}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="shrink-0 border-b p-2">
          <InputGroup>
            <InputGroupAddon>
              <MagnifyingGlassIcon />
            </InputGroupAddon>
            <InputGroupInput
              onChange={(event) => setQuery(event.currentTarget.value)}
              placeholder="Search"
              value={query}
            />
          </InputGroup>
        </div>
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
          {visible.length === 0 ? (
            <li className="px-4 py-10 text-center text-muted-foreground text-xs">
              No runs yet
            </li>
          ) : (
            visible.map((run) => (
              <li
                className="cursor-pointer px-3 py-2.5 transition-colors hover:bg-accent/40"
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
            ))
          )}
        </ul>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6">
          <TerminalWindowIcon
            className="size-9 text-muted-foreground/40"
            weight="duotone"
          />
          <p className="text-muted-foreground text-sm">
            Pick a version and database, then describe the task.
          </p>
        </div>
        <div className="shrink-0 border-t p-4">
          <div className="mx-auto max-w-3xl">
            <WorkbenchComposer autoFocus chipStyle="menus" />
          </div>
        </div>
      </section>
    </div>
  );
}
