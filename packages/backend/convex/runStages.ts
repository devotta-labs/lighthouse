import type { Doc } from "./_generated/dataModel";

type TriageRun = Pick<
  Doc<"triageRuns">,
  "error" | "finishedAt" | "stages" | "startedAt" | "status"
>;

type RunStages = NonNullable<Doc<"triageRuns">["stages"]>;

const stageStatusForLegacyRun = (
  status: TriageRun["status"]
): RunStages["triage"]["status"] => {
  if (status === "queued") {
    return "pending";
  }
  if (status === "running" || status === "cancelling") {
    return "running";
  }
  return status;
};

export const stagesForRun = (run: TriageRun): RunStages => {
  if (run.stages) {
    return run.stages;
  }

  const triageStatus = stageStatusForLegacyRun(run.status);
  const isFinished = triageStatus === "failed" || triageStatus === "succeeded";
  const isStarted = triageStatus !== "pending";

  return {
    triage: {
      ...(run.error ? { error: run.error } : {}),
      ...(isFinished && run.finishedAt ? { finishedAt: run.finishedAt } : {}),
      ...(isStarted && run.startedAt ? { startedAt: run.startedAt } : {}),
      status: triageStatus,
    },
    verifier: {
      ...(run.startedAt ? { finishedAt: run.startedAt } : {}),
      status: "skipped",
    },
  };
};
