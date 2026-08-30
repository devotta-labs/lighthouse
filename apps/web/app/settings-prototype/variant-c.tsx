"use client";

import {
  DatabaseIcon,
  DotsThreeIcon,
  LinkSimpleIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { Avatar, AvatarFallback } from "@workspace/ui/components/avatar";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { AddDatabaseDialog, dumpPath, VersionBadge } from "./atoms";
import type { DatabaseDraft, PrototypeDatabase } from "./fixture";

const SECTIONS = [
  { key: "databases", label: "Databases", ready: true },
  { key: "harnesses", label: "Harnesses", ready: false },
  { key: "sandboxes", label: "Sandboxes", ready: false },
] as const;

function initialsOf(name: string): string {
  return name
    .split(" ")
    .map((part) => part.slice(0, 1))
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function AddedByAvatar({ name }: { name: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={name}
        render={
          <Avatar size="sm">
            <AvatarFallback>{initialsOf(name)}</AvatarFallback>
          </Avatar>
        }
      />
      <TooltipContent>{name}</TooltipContent>
    </Tooltip>
  );
}

export function VariantC({
  databases,
  onAdd,
  onRemove,
}: {
  databases: PrototypeDatabase[];
  onAdd: (draft: DatabaseDraft) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-4">
      <header>
        <h1 className="font-semibold text-xl">Settings</h1>
        <p className="mt-1 text-muted-foreground text-sm">
          Shared configuration for the whole team.
        </p>
      </header>
      <div className="flex flex-col gap-8 md:grid md:grid-cols-[160px_1fr]">
        <nav aria-label="Settings sections" className="flex flex-col gap-0.5">
          {SECTIONS.map((section) => (
            <button
              className={
                section.ready
                  ? "border-foreground border-l-2 bg-accent/50 px-3 py-1.5 text-left font-medium text-sm"
                  : "border-transparent border-l-2 px-3 py-1.5 text-left text-muted-foreground text-sm disabled:cursor-not-allowed"
              }
              disabled={!section.ready}
              key={section.key}
              type="button"
            >
              {section.label}
              {section.ready ? null : (
                <span className="ml-1.5 text-[10px] uppercase">soon</span>
              )}
            </button>
          ))}
        </nav>
        <section className="flex min-w-0 flex-col gap-3">
          <div>
            <h2 className="font-medium text-sm">Databases</h2>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Public dumps offered when starting a workbench run.
            </p>
          </div>
          <TooltipProvider>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {databases.map((database) => (
                <div
                  className="flex flex-col gap-2.5 border p-4"
                  key={database.id}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <DatabaseIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate font-medium text-sm">
                        {database.name}
                      </span>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            aria-label={`Actions for ${database.name}`}
                            className="-mt-1.5 -mr-2"
                            size="icon"
                            variant="ghost"
                          />
                        }
                      >
                        <DotsThreeIcon weight="bold" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() =>
                            navigator.clipboard.writeText(database.dumpUrl)
                          }
                        >
                          Copy dump URL
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="text-destructive"
                          onClick={() => onRemove(database.id)}
                        >
                          Remove
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
                    <LinkSimpleIcon className="size-3.5 shrink-0" />
                    <span
                      className="truncate font-mono text-xs"
                      title={database.dumpUrl}
                    >
                      {dumpPath(database.dumpUrl)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <VersionBadge version={database.baseVersion} />
                    <AddedByAvatar name={database.addedBy} />
                  </div>
                </div>
              ))}
              <AddDatabaseDialog
                onAdd={onAdd}
                trigger={
                  <button
                    className="flex min-h-32 flex-col items-center justify-center gap-1.5 border border-dashed text-muted-foreground text-xs transition-colors hover:border-foreground/40 hover:text-foreground"
                    type="button"
                  >
                    <PlusIcon className="size-4" />
                    Add database
                  </button>
                }
              />
            </div>
          </TooltipProvider>
          {databases.length === 0 && (
            <p className="text-muted-foreground text-xs">
              No databases yet — the Workbench has nothing to offer until one is
              added.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
