"use client";

import { CaretDownIcon } from "@phosphor-icons/react";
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
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { cn } from "@workspace/ui/lib/utils";
import { type FormEvent, useState } from "react";
import { BASE_VERSIONS, type DatabaseDraft } from "./fixture";

export function VersionBadge({ version }: { version: string }) {
  return (
    <span className="inline-flex shrink-0 items-center border border-input bg-muted/40 px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
      {version}
    </span>
  );
}

const leadingSlash = /^\//;

export function dumpPath(dumpUrl: string): string {
  try {
    return new URL(dumpUrl).pathname.replace(leadingSlash, "");
  } catch {
    return dumpUrl;
  }
}

export function BaseVersionPicker({
  className,
  onChange,
  value,
}: {
  className?: string;
  onChange: (version: string) => void;
  value: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            className={cn("justify-between font-normal", className)}
            variant="outline"
          />
        }
      >
        {value === "" ? (
          <span className="text-muted-foreground">Version…</span>
        ) : (
          value
        )}
        <CaretDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-36">
        <DropdownMenuRadioGroup onValueChange={onChange} value={value}>
          {BASE_VERSIONS.map((version) => (
            <DropdownMenuRadioItem key={version} value={version}>
              {version}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function AddDatabaseDialog({
  onAdd,
  trigger,
}: {
  onAdd: (draft: DatabaseDraft) => void;
  trigger: React.ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [dumpUrl, setDumpUrl] = useState("");
  const [baseVersion, setBaseVersion] = useState("");
  const canSubmit =
    name.trim() !== "" && dumpUrl.trim() !== "" && baseVersion !== "";

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) {
      return;
    }
    onAdd({ baseVersion, dumpUrl: dumpUrl.trim(), name: name.trim() });
    setName("");
    setDumpUrl("");
    setBaseVersion("");
    setOpen(false);
  };

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger render={trigger} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add database</DialogTitle>
          <DialogDescription>
            Register a public DHIS2 dump so anyone on the team can pick it on
            the Workbench.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-5" onSubmit={submit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="database-name">Name</FieldLabel>
              <Input
                id="database-name"
                onChange={(event) => setName(event.target.value)}
                placeholder="Sierra Leone demo (2.43)"
                value={name}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="database-url">Public dump URL</FieldLabel>
              <Input
                className="font-mono"
                id="database-url"
                onChange={(event) => setDumpUrl(event.target.value)}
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
              <BaseVersionPicker
                onChange={setBaseVersion}
                value={baseVersion}
              />
              <FieldDescription>
                The version the dump was exported from — it is offered on that
                version and newer, never older.
              </FieldDescription>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button disabled={!canSubmit} type="submit">
              Add database
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
