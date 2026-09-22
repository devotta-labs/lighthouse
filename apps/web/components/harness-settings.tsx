"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import { DotsThreeIcon } from "@phosphor-icons/react";
import { api } from "@workspace/backend/convex/_generated/api";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import type { Preloaded } from "convex/react";
import { useMutation } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";

import { HarnessIcon } from "@/components/harness-icon";
import { HARNESS_LABELS } from "@/components/harness-labels";
import { SettingsNav } from "@/components/settings-nav";

interface HarnessEntry {
  disabled: boolean;
  provider: ExecutionHarnessProvider;
  reason?: string;
  slots: { leased: boolean; name: string; updatedAt: number }[];
  updatedAt?: number;
  updatedByName?: string;
}

const formatTimestamp = (timestamp?: number): string =>
  timestamp ? new Date(timestamp).toLocaleString() : "—";

const slotRows = (harness: HarnessEntry) =>
  harness.provider === "codex"
    ? harness.slots
    : [{ leased: false, name: "Environment credential", updatedAt: 0 }];

const HarnessDetails = ({
  detail,
  models,
  setConfirming,
}: {
  detail: HarnessEntry;
  models: Record<ExecutionHarnessProvider, string | undefined>;
  setConfirming: (value: boolean) => void;
}) => (
  <DialogContent>
    <DialogHeader>
      <DialogTitle appearance="with-icon" className="flex items-center">
        <HarnessIcon className="size-4 shrink-0" provider={detail.provider} />
        {HARNESS_LABELS[detail.provider]}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label={`Actions for ${HARNESS_LABELS[detail.provider]}`}
                className="ml-auto"
                size="icon"
                variant="ghost"
              />
            }
          >
            <DotsThreeIcon weight="bold" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              variant={detail.disabled ? "default" : "destructive"}
              onClick={() => setConfirming(true)}
            >
              {detail.disabled ? "Enable harness" : "Disable harness"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </DialogTitle>
      <DialogDescription>
        {models[detail.provider] ?? "Model not configured"}
      </DialogDescription>
    </DialogHeader>
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
      <dt className="text-muted-foreground">Status</dt>
      <dd>{detail.disabled ? "Disabled" : "Enabled"}</dd>
      {detail.disabled && detail.reason && (
        <>
          <dt className="text-muted-foreground">Reason</dt>
          <dd>{detail.reason}</dd>
        </>
      )}
      {detail.updatedByName && (
        <>
          <dt className="text-muted-foreground">Updated by</dt>
          <dd>
            {detail.updatedByName} · {formatTimestamp(detail.updatedAt)}
          </dd>
        </>
      )}
    </dl>
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Credential slots</h3>
      {slotRows(detail).length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No credential slots configured.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Slot</TableHead>
              <TableHead>Status</TableHead>
              {detail.provider === "codex" && (
                <TableHead>Last updated</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {slotRows(detail).map((slot) => (
              <TableRow key={slot.name}>
                <TableCell appearance="heading">{slot.name}</TableCell>
                <TableCell>{slot.leased ? "Leased" : "Available"}</TableCell>
                {detail.provider === "codex" && (
                  <TableCell>{formatTimestamp(slot.updatedAt)}</TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  </DialogContent>
);

export const HarnessSettings = ({
  models,
  preloadedHarnesses,
}: {
  models: Record<ExecutionHarnessProvider, string | undefined>;
  preloadedHarnesses: Preloaded<typeof api.harnessSettings.list>;
}) => {
  const harnesses = usePreloadedAuthQuery(preloadedHarnesses) ?? [];
  const setDisabled = useMutation(api.harnessSettings.setDisabled);

  const [detailProvider, setDetailProvider] =
    useState<ExecutionHarnessProvider | null>(null);

  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);

  const detail =
    harnesses.find((harness) => harness.provider === detailProvider) ?? null;

  const toggleDisabled = async () => {
    if (!detail) {
      return;
    }

    setPending(true);

    try {
      await setDisabled({
        disabled: !detail.disabled,
        provider: detail.provider,
      });
      toast.success(
        detail.disabled
          ? `${HARNESS_LABELS[detail.provider]} enabled`
          : `${HARNESS_LABELS[detail.provider]} disabled`
      );
      setConfirming(false);
    } catch (error) {
      toast.error("Could not update harness", {
        description: String(error),
      });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-4">
      <header>
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Shared configuration for the whole team.
        </p>
      </header>
      <div className="flex flex-col gap-8 md:grid md:grid-cols-[160px_1fr]">
        <SettingsNav active="harnesses" />
        <section className="flex min-w-0 flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {harnesses.map((harness) => (
              <button
                className="hover:bg-muted/40 flex flex-col gap-2.5 border p-4 text-left transition-colors"
                key={harness.provider}
                onClick={() => setDetailProvider(harness.provider)}
                type="button"
              >
                <div className="flex items-center gap-2">
                  <HarnessIcon
                    className="text-muted-foreground size-4 shrink-0"
                    provider={harness.provider}
                  />
                  <span className="truncate text-sm font-medium">
                    {HARNESS_LABELS[harness.provider]}
                  </span>
                  {harness.disabled && (
                    <span className="text-destructive ml-auto text-xs">
                      Disabled
                    </span>
                  )}
                </div>
                <span className="text-muted-foreground truncate font-mono text-xs">
                  {models[harness.provider] ?? "Model not configured"}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setDetailProvider(null);
          }
        }}
        open={detail !== null}
      >
        {detail && (
          <HarnessDetails
            detail={detail}
            models={models}
            setConfirming={setConfirming}
          />
        )}
      </Dialog>

      <AlertDialog onOpenChange={setConfirming} open={confirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {detail?.disabled ? "Enable" : "Disable"}{" "}
              {detail ? HARNESS_LABELS[detail.provider] : "harness"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {detail?.disabled
                ? "New triage and workbench runs will be able to use this harness again."
                : "New triage and workbench runs will be blocked from using this harness. Runs already in progress are not affected."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <Button
              disabled={pending}
              onClick={toggleDisabled}
              variant={detail?.disabled ? "default" : "destructive"}
            >
              {Boolean(pending) && "Saving…"}
              {!pending && Boolean(detail?.disabled) && "Enable harness"}
              {!pending && !detail?.disabled && "Disable harness"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export const HarnessSettingsSkeleton = () => (
  <div className="mx-auto w-full max-w-5xl space-y-6 py-4">
    <Skeleton className="h-12 w-64" />
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <Skeleton className="h-32" />
      <Skeleton className="h-32" />
    </div>
  </div>
);
