"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import {
  ClockIcon,
  DotsThreeIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  TerminalWindowIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { responseError } from "@workspace/backend/validation";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@workspace/ui/components/context-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Input } from "@workspace/ui/components/input";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@workspace/ui/components/input-group";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import type { Preloaded } from "convex/react";
import { useMutation } from "convex/react";
import Link from "next/link";
import type { FormEvent } from "react";
import { useState } from "react";
import { toast } from "sonner";

import type { HarnessAvailability } from "@/components/harness-options";
import { WorkbenchComposer } from "@/components/workbench-composer";
import type { WorkbenchRunStatus } from "@/components/workbench-status";
import { WorkbenchStatusDot } from "@/components/workbench-status";

const initialsOf = (name: string): string =>
  name
    .split(" ")
    .map((part) => part.slice(0, 1))
    .slice(0, 2)
    .join("")
    .toUpperCase();

const relativeTime = (timestamp: number): string => {
  const minutes = Math.max(1, Math.round((Date.now() - timestamp) / 60_000));

  if (minutes < 60) {
    return `${minutes}m ago`;
  }

  const hours = Math.round(minutes / 60);

  if (hours < 24) {
    return `${hours}h ago`;
  }

  return `${Math.round(hours / 24)}d ago`;
};

interface RunTarget {
  id: Id<"workbenchRuns">;
  name: string;
}

const RunStatusIndicator = ({ status }: { status: WorkbenchRunStatus }) => {
  if (status !== "queued") {
    return <WorkbenchStatusDot status={status} />;
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className="text-muted-foreground inline-flex shrink-0">
            <ClockIcon aria-hidden className="size-3.5" />
            <span className="sr-only">Queued</span>
          </span>
        }
      />
      <TooltipContent side="right">
        Waiting for the next available runner to pick up this task.
      </TooltipContent>
    </Tooltip>
  );
};

const useWorkbenchLanding = ({
  harnessAvailability,
  preloadedDatabases,
  preloadedRuns,
}: {
  harnessAvailability: HarnessAvailability;
  preloadedDatabases: Preloaded<typeof api.databases.list>;
  preloadedRuns: Preloaded<typeof api.workbenchRuns.list>;
}) => {
  const databases = usePreloadedAuthQuery(preloadedDatabases) ?? [];
  const runsData = usePreloadedAuthQuery(preloadedRuns);
  const renameRun = useMutation(api.workbenchRuns.rename);
  const [query, setQuery] = useState("");
  const [mine, setMine] = useState(false);
  const [renameTarget, setRenameTarget] = useState<RunTarget | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<RunTarget | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const needle = query.trim().toLowerCase();
  const currentUserId = runsData?.currentUserId;

  const visible = (runsData?.runs ?? []).filter((run) => {
    const title = run.name ?? run.prompt;

    return (
      (!mine || run.startedByUserId === currentUserId) &&
      (needle.length === 0 ||
        title.toLowerCase().includes(needle) ||
        run.prompt.toLowerCase().includes(needle))
    );
  });

  const submitRename = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!(renameTarget && renameValue.trim())) {
      return;
    }

    setIsRenaming(true);

    try {
      await renameRun({ name: renameValue, runId: renameTarget.id });
      setRenameTarget(null);
      toast.success("Run renamed");
    } catch (error) {
      toast.error("Could not rename run", { description: String(error) });
    } finally {
      setIsRenaming(false);
    }
  };

  const deleteRun = async () => {
    if (!deleteTarget) {
      return;
    }

    setIsDeleting(true);

    try {
      const response = await fetch(
        `/api/workbench/runs/${deleteTarget.id}/actions`,
        { method: "DELETE" }
      );

      if (!response.ok) {
        throw new Error(await responseError(response, "Could not delete run"));
      }

      setDeleteTarget(null);
      toast.success("Run deleted");
    } catch (error) {
      toast.error("Could not delete run", { description: String(error) });
    } finally {
      setIsDeleting(false);
    }
  };

  return {
    harnessAvailability,
    databases,
    query,
    setQuery,
    mine,
    setMine,
    renameTarget,
    setRenameTarget,
    renameValue,
    setRenameValue,
    deleteTarget,
    setDeleteTarget,
    isRenaming,
    isDeleting,
    visible,
    submitRename,
    deleteRun,
  };
};

export const WorkbenchLanding = (
  props: Parameters<typeof useWorkbenchLanding>[0]
) => {
  const {
    harnessAvailability,
    databases,
    query,
    setQuery,
    mine,
    setMine,
    renameTarget,
    setRenameTarget,
    renameValue,
    setRenameValue,
    deleteTarget,
    setDeleteTarget,
    isRenaming,
    isDeleting,
    visible,
    submitRename,
    deleteRun,
  } = useWorkbenchLanding(props);

  return (
    <>
      <div className="flex h-full min-h-0 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <section className="flex min-w-0 shrink-0 flex-col lg:order-last lg:flex-1">
          <div className="flex min-h-0 flex-col items-center justify-center gap-3 px-4 py-8 text-center lg:flex-1 lg:p-6">
            <TerminalWindowIcon
              className="text-muted-foreground/40 size-9"
              weight="duotone"
            />
            <p className="text-muted-foreground text-sm">
              Describe the task. Add a database only when it is useful.
            </p>
          </div>
          <div className="shrink-0 px-3 pb-4 sm:px-4">
            <div className="mx-auto max-w-3xl">
              <WorkbenchComposer
                databases={databases}
                harnessAvailability={harnessAvailability}
              />
            </div>
          </div>
        </section>
        <aside className="flex min-h-64 min-w-0 flex-1 flex-col border-t lg:order-first lg:min-h-0 lg:w-72 lg:flex-none lg:border-t-0 lg:border-r">
          <div className="flex min-h-11 shrink-0 items-center justify-between border-b px-3">
            <span className="text-sm font-medium">Runs</span>
            <div className="flex text-xs">
              <button
                aria-pressed={!mine}
                className={cn(
                  "min-h-11 px-3 py-0.5 lg:min-h-0 lg:px-2",
                  mine
                    ? "text-muted-foreground hover:text-foreground"
                    : "bg-foreground text-background"
                )}
                onClick={() => setMine(false)}
                type="button"
              >
                Everyone
              </button>
              <button
                aria-pressed={mine}
                className={cn(
                  "min-h-11 px-3 py-0.5 lg:min-h-0 lg:px-2",
                  mine
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:text-foreground"
                )}
                onClick={() => setMine(true)}
                type="button"
              >
                Mine
              </button>
            </div>
          </div>
          <div className="shrink-0 border-b p-2">
            <InputGroup className="h-11 lg:h-8">
              <InputGroupAddon>
                <MagnifyingGlassIcon />
              </InputGroupAddon>
              <InputGroupInput
                aria-label="Search runs"
                appearance="comfortable"
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder="Search"
                value={query}
              />
            </InputGroup>
          </div>
          <TooltipProvider>
            <ul className="min-h-0 flex-1 divide-y overflow-y-auto">
              {visible.length === 0 ? (
                <li className="text-muted-foreground px-4 py-10 text-center text-xs">
                  No runs yet
                </li>
              ) : (
                visible.map((run) => {
                  const title = run.name ?? run.prompt;
                  const isPending = run._id.startsWith("optimistic:");

                  const runContent = (
                    <>
                      <div className="flex items-center gap-2">
                        <RunStatusIndicator status={run.status} />
                        <span className="truncate text-sm">{title}</span>
                      </div>
                      <div className="text-muted-foreground mt-0.5 truncate pl-3.5 text-xs">
                        {initialsOf(run.startedByName)} ·{" "}
                        {relativeTime(run._creationTime)}
                      </div>
                    </>
                  );

                  const runLink = (
                    <Link
                      className="hover:bg-accent/40 block min-w-0 flex-1 px-3 py-2.5 transition-colors"
                      href={`/workbench/runs/${run._id}`}
                    >
                      {runContent}
                    </Link>
                  );

                  if (isPending) {
                    return (
                      <li
                        className="group flex items-center opacity-60"
                        key={run._id}
                      >
                        <span className="block min-w-0 flex-1 px-3 py-2.5">
                          {runContent}
                        </span>
                      </li>
                    );
                  }

                  return (
                    <li className="group flex items-center" key={run._id}>
                      <ContextMenu>
                        <ContextMenuTrigger render={runLink} />
                        <ContextMenuContent>
                          <ContextMenuItem
                            onClick={() => {
                              setRenameTarget({ id: run._id, name: title });
                              setRenameValue(title);
                            }}
                          >
                            <PencilSimpleIcon />
                            Rename
                          </ContextMenuItem>
                          <ContextMenuSeparator />
                          <ContextMenuItem
                            onClick={() =>
                              setDeleteTarget({ id: run._id, name: title })
                            }
                            variant="destructive"
                          >
                            <TrashIcon />
                            Delete
                          </ContextMenuItem>
                        </ContextMenuContent>
                      </ContextMenu>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button
                              aria-label={`Actions for ${title}`}
                              className="mr-1 size-11 lg:size-8"
                              size="icon"
                              variant="ghost"
                            >
                              <DotsThreeIcon weight="bold" />
                            </Button>
                          }
                        />
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            className="min-h-11 lg:min-h-0"
                            closeOnClick
                            onClick={() => {
                              setRenameTarget({ id: run._id, name: title });
                              setRenameValue(title);
                            }}
                          >
                            <PencilSimpleIcon />
                            Rename
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="min-h-11 lg:min-h-0"
                            closeOnClick
                            onClick={() =>
                              setDeleteTarget({ id: run._id, name: title })
                            }
                            variant="destructive"
                          >
                            <TrashIcon />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </li>
                  );
                })
              )}
            </ul>
          </TooltipProvider>
        </aside>
      </div>

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setRenameTarget(null);
          }
        }}
        open={renameTarget !== null}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <form className="grid gap-4" onSubmit={submitRename}>
            <DialogHeader>
              <DialogTitle>Rename run</DialogTitle>
              <DialogDescription>
                Choose a name that makes this run easier to find.
              </DialogDescription>
            </DialogHeader>
            <label className="grid gap-1.5" htmlFor="workbench-run-name">
              <span className="text-xs font-medium">Name</span>
              <Input
                autoFocus
                appearance="responsive"
                className="h-11 md:h-8"
                disabled={isRenaming}
                id="workbench-run-name"
                maxLength={120}
                onChange={(event) => setRenameValue(event.currentTarget.value)}
                value={renameValue}
              />
            </label>
            <DialogFooter className="[&_button]:h-11 md:[&_button]:h-8">
              <Button
                disabled={isRenaming}
                onClick={() => setRenameTarget(null)}
                type="button"
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                disabled={isRenaming || renameValue.trim().length === 0}
                type="submit"
              >
                {isRenaming ? "Saving…" : "Save name"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
          }
        }}
        open={deleteTarget !== null}
      >
        <AlertDialogContent overlayProps={{ forceRender: true }}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete run?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the run and its data. Active work will be
              stopped. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="[&_button]:h-11 md:[&_button]:h-8">
            <AlertDialogCancel disabled={isDeleting}>
              Keep run
            </AlertDialogCancel>
            <Button
              disabled={isDeleting}
              onClick={deleteRun}
              variant="destructive"
            >
              <TrashIcon />
              {isDeleting ? "Deleting…" : "Delete run"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
