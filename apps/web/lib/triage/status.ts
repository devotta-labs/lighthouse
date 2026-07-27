import type { Doc } from "@workspace/backend/convex/_generated/dataModel"

export const TICKET_STATUS_LABELS: Record<Doc<"tickets">["status"], string> = {
  open: "Open",
  triaging: "Triaging",
  reproduced: "Reproduced",
  notReproducible: "Not reproducible",
  needsHuman: "Needs human",
  failed: "Failed",
  closed: "Closed",
}

export const RUN_STATUS_LABELS: Record<Doc<"triageRuns">["status"], string> = {
  queued: "Queued",
  running: "Running",
  succeeded: "Succeeded",
  failed: "Failed",
}

export const RUN_STATUS_STYLES: Record<Doc<"triageRuns">["status"], string> = {
  queued: "bg-muted text-muted-foreground",
  running: "bg-blue-500/10 text-blue-600",
  succeeded: "bg-emerald-500/10 text-emerald-600",
  failed: "bg-red-500/10 text-red-600",
}
