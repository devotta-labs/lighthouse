"use client";

import { XIcon } from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { type FormEvent, useState } from "react";
import { BaseVersionPicker, VersionBadge } from "./atoms";
import type { DatabaseDraft, PrototypeDatabase } from "./fixture";

export function VariantB({
  databases,
  onAdd,
  onRemove,
}: {
  databases: PrototypeDatabase[];
  onAdd: (draft: DatabaseDraft) => void;
  onRemove: (id: string) => void;
}) {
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
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-4">
      <header>
        <h1 className="font-semibold text-xl">Settings</h1>
        <p className="mt-1 text-muted-foreground text-sm">
          Shared configuration for the whole team.
        </p>
      </header>
      <section className="border p-4">
        <h2 className="font-medium text-sm">Add a database</h2>
        <form className="mt-4 flex flex-col gap-2" onSubmit={submit}>
          <div className="flex gap-2">
            <Input
              aria-label="Name"
              className="flex-1"
              onChange={(event) => setName(event.target.value)}
              placeholder="Name"
              value={name}
            />
            <BaseVersionPicker
              className="w-36 shrink-0"
              onChange={setBaseVersion}
              value={baseVersion}
            />
          </div>
          <div className="flex gap-2">
            <Input
              aria-label="Public dump URL"
              className="flex-1 font-mono"
              onChange={(event) => setDumpUrl(event.target.value)}
              placeholder="https://databases.dhis2.org/…"
              type="url"
              value={dumpUrl}
            />
            <Button
              className="w-36 shrink-0"
              disabled={!canSubmit}
              type="submit"
            >
              Add database
            </Button>
          </div>
        </form>
        <p className="mt-3 text-muted-foreground text-xs/relaxed">
          A public .sql.gz dump. The base version is the version it was exported
          from — it is offered on that version and newer.
        </p>
      </section>
      <section className="border">
        <div className="border-b px-4 py-3">
          <h2 className="font-medium text-sm">
            Databases ({databases.length})
          </h2>
        </div>
        {databases.length === 0 ? (
          <p className="p-4 text-muted-foreground text-xs">
            No databases yet. Add the first one above.
          </p>
        ) : (
          <div className="divide-y">
            {databases.map((database) => (
              <div
                className="flex items-center gap-3 px-4 py-3"
                key={database.id}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{database.name}</span>
                    <VersionBadge version={database.baseVersion} />
                  </div>
                  <p className="mt-0.5 truncate font-mono text-muted-foreground text-xs">
                    {database.dumpUrl}
                  </p>
                </div>
                <span className="shrink-0 text-muted-foreground text-xs">
                  {database.addedBy} · {database.addedAgo}
                </span>
                <Button
                  aria-label={`Remove ${database.name}`}
                  className="shrink-0 text-muted-foreground hover:text-destructive"
                  onClick={() => onRemove(database.id)}
                  size="icon"
                  variant="ghost"
                >
                  <XIcon />
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
