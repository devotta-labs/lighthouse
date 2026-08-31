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
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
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

const PATCH_VERSIONS = ["2.43.1", "2.42.5", "2.42.0", "2.41.0"];
const PATCH_VERSION_ITEMS = PATCH_VERSIONS.map((version) => ({
  label: version,
  value: version,
}));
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
}: {
  preloadedDatabases: Preloaded<typeof api.databases.list>;
}) {
  const databases = usePreloadedAuthQuery(preloadedDatabases) ?? [];
  const addDatabase = useMutation(api.databases.add);
  const removeDatabase = useMutation(api.databases.remove);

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
          <span className="border-foreground border-l-2 bg-accent/50 px-3 py-1.5 font-medium text-sm">
            Databases
          </span>
          <span className="border-transparent border-l-2 px-3 py-1.5 text-muted-foreground text-sm">
            Harnesses <span className="ml-1.5 text-[10px] uppercase">soon</span>
          </span>
          <span className="border-transparent border-l-2 px-3 py-1.5 text-muted-foreground text-sm">
            Sandboxes <span className="ml-1.5 text-[10px] uppercase">soon</span>
          </span>
        </nav>
        <section className="flex min-w-0 flex-col gap-3">
          <div>
            <h2 className="font-medium text-sm">Databases</h2>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Public dumps offered when starting a Workbench run.
            </p>
          </div>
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
                            removeDatabase({ databaseId: database._id }).catch(
                              (error: unknown) =>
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex border border-input bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                      {database.baseVersion}
                    </span>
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

function AddDatabaseDialog({
  onAdd,
}: {
  onAdd: (database: {
    baseVersion: string;
    dumpUrl: string;
    name: string;
  }) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [dumpUrl, setDumpUrl] = useState("");
  const [baseVersion, setBaseVersion] = useState("");
  const [pending, setPending] = useState(false);
  const canSubmit =
    name.trim().length > 0 &&
    dumpUrl.trim().length > 0 &&
    baseVersion.length > 0;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }
    setPending(true);
    try {
      await onAdd({ baseVersion, dumpUrl: dumpUrl.trim(), name: name.trim() });
      setName("");
      setDumpUrl("");
      setBaseVersion("");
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
            Register a public DHIS2 dump for Workbench runs.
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
              <FieldDescription>
                A .sql.gz anyone can download without credentials.
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel>Version</FieldLabel>
              <Select
                items={PATCH_VERSION_ITEMS}
                onValueChange={(value) => setBaseVersion(value ?? "")}
                value={baseVersion || null}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Version…" />
                </SelectTrigger>
                <SelectContent>
                  {PATCH_VERSIONS.map((version) => (
                    <SelectItem key={version} value={version}>
                      {version}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                Offered on that version and newer, never older.
              </FieldDescription>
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
