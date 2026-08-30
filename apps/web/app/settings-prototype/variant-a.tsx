"use client";

import { DatabaseIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@workspace/ui/components/alert-dialog";
import { Button } from "@workspace/ui/components/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { AddDatabaseDialog, VersionBadge } from "./atoms";
import type { DatabaseDraft, PrototypeDatabase } from "./fixture";

function RemoveDatabaseButton({
  database,
  onRemove,
}: {
  database: PrototypeDatabase;
  onRemove: (id: string) => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button
            aria-label={`Remove ${database.name}`}
            className="text-muted-foreground hover:text-destructive"
            size="icon"
            variant="ghost"
          />
        }
      >
        <TrashIcon />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {database.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            New workbench runs can no longer pick it. The dump itself is not
            touched.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel render={<Button variant="outline" />}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogCancel
            onClick={() => onRemove(database.id)}
            render={<Button variant="destructive" />}
          >
            Remove
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function VariantA({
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
      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-medium text-sm">Databases</h2>
            <p className="mt-0.5 text-muted-foreground text-xs">
              Public dumps offered when starting a workbench run.
            </p>
          </div>
          <AddDatabaseDialog
            onAdd={onAdd}
            trigger={
              <Button size="sm">
                <PlusIcon />
                Add database
              </Button>
            }
          />
        </div>
        {databases.length === 0 ? (
          <div className="flex flex-col items-center gap-2 border border-dashed py-12 text-center">
            <DatabaseIcon className="size-6 text-muted-foreground" />
            <p className="font-medium text-sm">No databases yet</p>
            <p className="max-w-sm text-muted-foreground text-xs">
              Register a public dump so it can be picked on the Workbench.
            </p>
            <AddDatabaseDialog
              onAdd={onAdd}
              trigger={
                <Button className="mt-2" size="sm" variant="outline">
                  <PlusIcon />
                  Add database
                </Button>
              }
            />
          </div>
        ) : (
          <div className="border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Dump URL</TableHead>
                  <TableHead>Base version</TableHead>
                  <TableHead>Added</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {databases.map((database) => (
                  <TableRow key={database.id}>
                    <TableCell className="font-medium">
                      {database.name}
                    </TableCell>
                    <TableCell className="max-w-64">
                      <span className="block truncate font-mono text-muted-foreground text-xs">
                        {database.dumpUrl}
                      </span>
                    </TableCell>
                    <TableCell>
                      <VersionBadge version={database.baseVersion} />
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {database.addedBy} · {database.addedAgo}
                    </TableCell>
                    <TableCell className="py-1">
                      <RemoveDatabaseButton
                        database={database}
                        onRemove={onRemove}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}
