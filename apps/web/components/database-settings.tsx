"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import {
  DatabaseIcon,
  DotsThreeIcon,
  LinkSimpleIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { api } from "@workspace/backend/convex/_generated/api";
import { Avatar, AvatarFallback } from "@workspace/ui/components/avatar";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import type { Preloaded } from "convex/react";
import { useMutation } from "convex/react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { CodexSettings } from "@/components/codex-settings";

const LEADING_SLASH = /^\//;

const initialsOf = (name: string): string =>
  name
    .split(" ")
    .map((part) => part.slice(0, 1))
    .slice(0, 2)
    .join("")
    .toUpperCase();

const dumpPath = (dumpUrl: string): string => {
  try {
    return new URL(dumpUrl).pathname.replace(LEADING_SLASH, "");
  } catch {
    return dumpUrl;
  }
};

export function DatabaseSettings({
  preloadedDatabases,
  preloadedCodexCredentials,
  preloadedCodexLogin,
}: {
  preloadedDatabases: Preloaded<typeof api.databases.list>;
  preloadedCodexCredentials: Preloaded<typeof api.codexCredentials.list>;
  preloadedCodexLogin: Preloaded<typeof api.codexCredentials.latestLogin>;
}) {
  const databases = usePreloadedAuthQuery(preloadedDatabases) ?? [];
  const addDatabase = useMutation(api.databases.add);
  const removeDatabase = useMutation(api.databases.remove);
  const [section, setSection] = useState<"databases" | "harnesses">(
    "databases"
  );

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
          <button
            aria-current={section === "databases" ? "page" : undefined}
            className={`border-l-2 px-3 py-1.5 text-left text-sm ${section === "databases" ? "border-foreground bg-accent/50 font-medium" : "border-transparent text-muted-foreground"}`}
            onClick={() => setSection("databases")}
            type="button"
          >
            Databases
          </button>
          <button
            aria-current={section === "harnesses" ? "page" : undefined}
            className={`border-l-2 px-3 py-1.5 text-left text-sm ${section === "harnesses" ? "border-foreground bg-accent/50 font-medium" : "border-transparent text-muted-foreground"}`}
            onClick={() => setSection("harnesses")}
            type="button"
          >
            Harnesses
          </button>
          <span className="border-transparent border-l-2 px-3 py-1.5 text-muted-foreground text-sm">
            Sandboxes
          </span>
        </nav>
        {section === "harnesses" ? (
          <CodexSettings
            preloadedCredentials={preloadedCodexCredentials}
            preloadedLogin={preloadedCodexLogin}
          />
        ) : (
          <section className="flex min-w-0 flex-col gap-3">
            <TooltipProvider>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {databases.map((database) => (
                  <div
                    className="flex flex-col gap-2.5 border p-4"
                    key={database._id}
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
                            onClick={() => {
                              navigator.clipboard
                                .writeText(database.dumpUrl)
                                .then(() => toast.success("Dump URL copied"))
                                .catch(() => toast.error("Could not copy URL"));
                            }}
                          >
                            Copy dump URL
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-destructive"
                            onClick={() => {
                              removeDatabase({
                                databaseId: database._id,
                              }).catch((error: unknown) =>
                                toast.error("Could not remove database", {
                                  description: String(error),
                                })
                              );
                            }}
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
                    <div className="flex justify-end">
                      <Tooltip>
                        <TooltipTrigger
                          aria-label={database.addedByName}
                          render={
                            <Avatar size="sm">
                              <AvatarFallback>
                                {initialsOf(database.addedByName)}
                              </AvatarFallback>
                            </Avatar>
                          }
                        />
                        <TooltipContent>{database.addedByName}</TooltipContent>
                      </Tooltip>
                    </div>
                  </div>
                ))}
                <AddDatabaseDialog
                  onAdd={async (database) => {
                    await addDatabase(database);
                    toast.success("Database added");
                  }}
                />
              </div>
            </TooltipProvider>
          </section>
        )}
      </div>
    </div>
  );
}

function AddDatabaseDialog({
  onAdd,
}: {
  onAdd: (database: { dumpUrl: string; name: string }) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [dumpUrl, setDumpUrl] = useState("");
  const [pending, setPending] = useState(false);
  const canSubmit = name.trim().length > 0 && dumpUrl.trim().length > 0;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }
    setPending(true);
    try {
      await onAdd({ dumpUrl: dumpUrl.trim(), name: name.trim() });
      setName("");
      setDumpUrl("");
      setOpen(false);
    } catch (error) {
      toast.error("Could not add database", { description: String(error) });
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger
        render={
          <button
            className="flex min-h-32 flex-col items-center justify-center gap-1.5 border border-dashed text-muted-foreground text-xs transition-colors hover:border-foreground/40 hover:text-foreground"
            type="button"
          >
            <PlusIcon className="size-4" />
            Add database
          </button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add database</DialogTitle>
          <DialogDescription>
            Register a public database for Workbench runs.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-5" onSubmit={submit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="database-name">Name</FieldLabel>
              <Input
                id="database-name"
                onChange={(event) => setName(event.currentTarget.value)}
                placeholder="Sierra Leone demo"
                value={name}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="database-url">Public dump URL</FieldLabel>
              <Input
                className="font-mono"
                id="database-url"
                onChange={(event) => setDumpUrl(event.currentTarget.value)}
                placeholder="https://databases.dhis2.org/…"
                type="url"
                value={dumpUrl}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button disabled={!canSubmit || pending} type="submit">
              {pending ? "Adding…" : "Add database"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DatabaseSettingsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 py-4">
      <Skeleton className="h-12 w-64" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
    </div>
  );
}
