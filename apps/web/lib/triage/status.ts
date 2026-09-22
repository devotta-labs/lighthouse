import type {
  RunResult as StoredRunResult,
  RunStages,
  RunStatus,
  TicketStatus,
} from "@workspace/backend/schemas";

import type { RouterOutputs } from "@/lib/trpc/types";

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  closed: "Closed",
  failed: "Failed",
  needsHuman: "Needs human",
  notReproducible: "Not reproducible",
  open: "Open",
  queued: "Queued",
  reproduced: "Reproduced",
  triaging: "Triaging",
};

export const RUN_STATUS_LABELS: Record<RunStatus, string> = {
  cancelling: "Cancelling",
  failed: "Failed",
  queued: "Queued",
  running: "Running",
  succeeded: "Succeeded",
};

export const RUN_STATUS_STYLES: Record<RunStatus, string> = {
  cancelling: "bg-muted text-muted-foreground",
  failed: "bg-red-500/10 text-red-600",
  queued: "bg-muted text-muted-foreground",
  running: "bg-blue-500/10 text-blue-600",
  succeeded: "bg-emerald-500/10 text-emerald-600",
};

export const isFinishedRunStatus = (status: RunStatus): boolean =>
  status === "succeeded" || status === "failed";

type WatchedRun = NonNullable<RouterOutputs["runs"]["watch"]>["run"];

export const stageStreamSignalApi = (
  run: WatchedRun | undefined,
  stage: "triage" | "verifier"
): string | null => {
  const stageStatus = run?.stages[stage].status;
  const stageActive = stageStatus === "pending" || stageStatus === "running";

  if (!(run?.workflowRunId && stageActive) || isFinishedRunStatus(run.status)) {
    return null;
  }

  return `/api/triage/stages/${stage}/${run.workflowRunId}/stream`;
};

export type RunResult = StoredRunResult;

export type OverallVerdict = RunResult["overallVerdict"];

export type CheckVerdict = RunResult["checks"][number]["verdict"];

export const OVERALL_VERDICT_LABELS: Record<OverallVerdict, string> = {
  needsHuman: "Needs human review",
  notReproducible: "Not reproducible",
  reproduced: "Reproduced",
};

export const CHECK_VERDICT_LABELS: Record<CheckVerdict, string> = {
  notReproduced: "Not reproduced",
  reproduced: "Reproduced",
  skipped: "Skipped",
};

export const VERDICT_DOT_STYLES: Record<OverallVerdict | CheckVerdict, string> =
  {
    needsHuman: "bg-amber-500",
    notReproduced: "bg-muted-foreground/40",
    notReproducible: "bg-muted-foreground/40",
    reproduced: "bg-foreground",
    skipped: "bg-transparent ring-1 ring-inset ring-muted-foreground/40",
  };

export const VERDICT_TEXT_STYLES: Record<
  OverallVerdict | CheckVerdict,
  string
> = {
  needsHuman: "text-amber-600 dark:text-amber-500",
  notReproduced: "text-muted-foreground",
  notReproducible: "text-muted-foreground",
  reproduced: "text-foreground",
  skipped: "text-muted-foreground/70",
};

export const STAGE_TITLES = {
  triage: "Reproducing ticket",
  verifier: "Checking ticket quality",
} as const;

export const STAGE_DOT_STYLES: Record<RunStages["triage"]["status"], string> = {
  failed: "bg-red-600",
  pending: "ring-1 ring-border",
  running: "ring-1 ring-border",
  skipped: "bg-border",
  succeeded: "bg-foreground",
};
