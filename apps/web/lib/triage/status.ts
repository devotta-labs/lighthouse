import type { Doc } from "@workspace/backend/convex/_generated/dataModel"

export const TICKET_STATUS_LABELS: Record<Doc<"tickets">["status"], string> = {
  open: "Open",
  queued: "Queued",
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
  cancelling: "Cancelling",
  succeeded: "Succeeded",
  failed: "Failed",
}

export const RUN_STATUS_STYLES: Record<Doc<"triageRuns">["status"], string> = {
  queued: "bg-muted text-muted-foreground",
  running: "bg-blue-500/10 text-blue-600",
  cancelling: "bg-muted text-muted-foreground",
  succeeded: "bg-emerald-500/10 text-emerald-600",
  failed: "bg-red-500/10 text-red-600",
}

export type RunResult = NonNullable<Doc<"triageRuns">["result"]>
export type OverallVerdict = RunResult["overallVerdict"]
export type CheckVerdict = RunResult["checks"][number]["verdict"]

export const OVERALL_VERDICT_LABELS: Record<OverallVerdict, string> = {
  reproduced: "Reproduced",
  notReproducible: "Not reproducible",
  needsHuman: "Needs human review",
}

export const CHECK_VERDICT_LABELS: Record<CheckVerdict, string> = {
  reproduced: "Reproduced",
  notReproduced: "Not reproduced",
  skipped: "Skipped",
}

export const VERDICT_DOT_STYLES: Record<OverallVerdict | CheckVerdict, string> =
  {
    reproduced: "bg-foreground",
    notReproducible: "bg-muted-foreground/40",
    notReproduced: "bg-muted-foreground/40",
    needsHuman: "bg-amber-500",
    skipped: "bg-transparent ring-1 ring-inset ring-muted-foreground/40",
  }

export const VERDICT_TEXT_STYLES: Record<
  OverallVerdict | CheckVerdict,
  string
> = {
  reproduced: "text-foreground",
  notReproducible: "text-muted-foreground",
  notReproduced: "text-muted-foreground",
  needsHuman: "text-amber-600 dark:text-amber-500",
  skipped: "text-muted-foreground/70",
}
