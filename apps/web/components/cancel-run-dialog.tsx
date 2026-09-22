"use client";

import { XCircleIcon } from "@phosphor-icons/react";
import { useQueryClient } from "@tanstack/react-query";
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
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

import { cancelTriage } from "@/app/triage/actions";

export const useCancelTriage = (
  runId: string,
  onSuccess?: () => void,
  redirectTo: string | null = "/triage"
): UseCancelTriageResult => {
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const queryClient = useQueryClient();

  const requestCancel = () => {
    startTransition(async () => {
      const result = await cancelTriage(runId);

      if (result.ok) {
        await queryClient.invalidateQueries();
        toast.success("Run canceled");
        onSuccess?.();

        if (redirectTo) {
          router.push(redirectTo);
        }
      } else {
        toast.error(result.error);
      }
    });
  };

  return { isPending, requestCancel };
};

export const CancelRunDialog = ({
  open,
  onOpenChange,
  onConfirm,
  isPending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  isPending: boolean;
}) => (
  <AlertDialog onOpenChange={onOpenChange} open={open}>
    <AlertDialogContent overlayProps={{ forceRender: true }}>
      <AlertDialogHeader>
        <AlertDialogTitle>Cancel triage run?</AlertDialogTitle>
        <AlertDialogDescription>
          This permanently deletes the triage run and all of its data. This
          action cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={isPending}>Keep run</AlertDialogCancel>
        <Button disabled={isPending} onClick={onConfirm} variant="destructive">
          <XCircleIcon />
          {isPending ? "Cancelling…" : "Cancel run"}
        </Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

interface UseCancelTriageResult {
  isPending: boolean;
  requestCancel: () => void;
}
