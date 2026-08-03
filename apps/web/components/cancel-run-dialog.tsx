"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { XCircleIcon } from "@phosphor-icons/react"
import { Button } from "@workspace/ui/components/button"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@workspace/ui/components/alert-dialog"

import { cancelTriage } from "@/app/triage/actions"

export function useCancelTriage(
  runId: string,
  onSuccess?: () => void
): {
  isPending: boolean
  requestCancel: () => void
} {
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  const requestCancel = () => {
    startTransition(async () => {
      const result = await cancelTriage(runId)
      if (result.ok) {
        toast.success("Run canceled")
        onSuccess?.()
        router.push("/triage")
      } else {
        toast.error(result.error)
      }
    })
  }

  return { isPending, requestCancel }
}

export function CancelRunDialog({
  open,
  onOpenChange,
  onConfirm,
  isPending,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  isPending: boolean
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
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
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isPending}
          >
            <XCircleIcon />
            {isPending ? "Cancelling…" : "Cancel run"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
