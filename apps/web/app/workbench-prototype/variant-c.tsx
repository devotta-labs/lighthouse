"use client";

import { MagnifyingGlassIcon } from "@phosphor-icons/react";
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
  DATABASES,
  databaseById,
  formatRelative,
  HARNESSES,
  VERSIONS,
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
      <aside className="flex w-80 shrink-0 flex-col border-r">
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
              placeholder="Search runs"
              value={query}
            />
          </InputGroup>
        </div>
        <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
          {visible.length === 0 ? (
            <li className="px-4 py-10 text-center text-muted-foreground text-xs">
              {runs.length === 0
                ? "No runs yet. The first one will show up here."
                : "Nothing matches."}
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
                <div className="mt-1 truncate pl-3.5 text-[11px] text-muted-foreground">
                  {run.member.initials} · {versionLabel(run.version)} ·{" "}
                  {databaseById(run.databaseId).name} ·{" "}
                  {formatRelative(run.startedAt)}
                </div>
              </li>
            ))
          )}
        </ul>
      </aside>
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6">
          <div className="flex max-w-xl flex-col items-center gap-5 text-center">
            <div>
              <h1 className="font-semibold text-xl tracking-tight">
                New workbench run
              </h1>
              <p className="mt-1 text-muted-foreground text-sm">
                The agent boots the DHIS2 you pick, loads the database and works
                through your prompt. Expect a 3–5 minute cold start before the
                first result.
              </p>
            </div>
            <dl className="grid w-full grid-cols-3 gap-2 text-left text-xs">
              <Fact
                label="Versions"
                value={VERSIONS.map(versionLabel).join(" · ")}
              />
              <Fact
                label="Databases"
                value={`${DATABASES.length} shared, managed in Settings`}
              />
              <Fact
                label="Harnesses"
                value={HARNESSES.map((harness) => harness.name).join(" · ")}
              />
            </dl>
          </div>
        </div>
        <div className="shrink-0 border-t p-4">
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            <WorkbenchComposer autoFocus chipStyle="toggles" />
            <p className="text-center text-[11px] text-muted-foreground">
              Enter to start · Shift+Enter for a new line · attachments land in
              ./attachments/
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="border px-3 py-2">
      <dt className="text-[11px] text-muted-foreground uppercase tracking-wide">
        {label}
      </dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}
