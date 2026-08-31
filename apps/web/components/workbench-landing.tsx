"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import {
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  TerminalWindowIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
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
import { type Preloaded, useMutation } from "convex/react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";

import { WorkbenchComposer } from "@/components/workbench-composer";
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

const NO_DATABASE_TOOLTIP =
  "An admin must add a database in Settings before you can start a Workbench run.";

interface RunTarget {
  id: Id<"workbenchRuns">;
  name: string;
}

export function WorkbenchLanding({
  isCodexConfigured,
  preloadedDatabases,
  preloadedRuns,
}: {
  isCodexConfigured: boolean;
  preloadedDatabases: Preloaded<typeof api.databases.list>;
  preloadedRuns: Preloaded<typeof api.workbenchRuns.list>;
}) {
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
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error ?? "Could not delete run");
      }
      setDeleteTarget(null);
      toast.success("Run deleted");
    } catch (error) {
      toast.error("Could not delete run", { description: String(error) });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div className="flex h-full min-h-0">
        <aside className="flex w-72 shrink-0 flex-col border-r">
          <div className="flex h-11 shrink-0 items-center justify-between border-b px-3">
            <span className="font-medium text-sm">Runs</span>
            <div className="flex text-xs">
              <button
                className={cn(
                  "px-2 py-0.5",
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
                className={cn(
                  "px-2 py-0.5",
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
              visible.map((run) => {
                const title = run.name ?? run.prompt;
                const runLink = (
                  <Link
                    className="block px-3 py-2.5 transition-colors hover:bg-accent/40"
                    href={`/workbench/runs/${run._id}`}
                  >
                    <div className="flex items-center gap-2">
                      <WorkbenchStatusDot status={run.status} />
                      <span className="truncate text-sm">{title}</span>
                    </div>
                    <div className="mt-0.5 truncate pl-3.5 text-[11px] text-muted-foreground">
                      {initialsOf(run.startedByName)} · {run.version} ·{" "}
                      {relativeTime(run._creationTime)}
                    </div>
                  </Link>
                );

                return (
                  <li key={run._id}>
                    {run.canManage ? (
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
                    ) : (
                      runLink
                    )}
                  </li>
                );
              })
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
              {databases.length > 0
                ? "Pick a version and database, then describe the task."
                : "An admin must add a database before the first run."}
            </p>
          </div>
          <div className="shrink-0 px-4 pb-4">
            <div className="mx-auto max-w-3xl">
              {databases.length === 0 ? (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger render={<div />}>
                      <WorkbenchComposer
                        databases={databases}
                        disabled
                        isCodexConfigured={isCodexConfigured}
                      />
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      {NO_DATABASE_TOOLTIP}
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              ) : (
                <WorkbenchComposer
                  databases={databases}
                  isCodexConfigured={isCodexConfigured}
                />
              )}
            </div>
          </div>
        </section>
      </div>

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setRenameTarget(null);
          }
        }}
        open={renameTarget !== null}
      >
        <DialogContent>
          <form className="grid gap-4" onSubmit={submitRename}>
            <DialogHeader>
              <DialogTitle>Rename run</DialogTitle>
              <DialogDescription>
                Choose a name that makes this run easier to find.
              </DialogDescription>
            </DialogHeader>
            <label className="grid gap-1.5" htmlFor="workbench-run-name">
              <span className="font-medium text-xs">Name</span>
              <Input
                autoFocus
                disabled={isRenaming}
                id="workbench-run-name"
                maxLength={120}
                onChange={(event) => setRenameValue(event.currentTarget.value)}
                value={renameValue}
              />
            </label>
            <DialogFooter>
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
              {deleteTarget
                ? `“${deleteTarget.name}” and its transcript and artifacts will be permanently deleted. Any active work will be stopped. This action cannot be undone.`
                : "This run will be permanently deleted. This action cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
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
}
