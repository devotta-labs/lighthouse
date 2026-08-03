"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { XCircleIcon } from "@phosphor-icons/react"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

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
  summary,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  isPending: boolean
  summary: string
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel triage run?</DialogTitle>
          <DialogDescription>
            The run for “{summary}” and all its data will be permanently
            deleted.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            Keep run
          </Button>
          <Button
            variant="destructive"
            onClick={onConfirm}
            disabled={isPending}
          >
            <XCircleIcon />
            {isPending ? "Cancelling…" : "Cancel run"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function useCancelConfirmation() {
  const [open, setOpen] = useState(false)
  return { open, setOpen }
}
