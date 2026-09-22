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

  const stages: RunStages = {
    triage: { status: triageStatus },
    verifier: { status: "skipped" },
  };

  if (run.error) {
    stages.triage.error = run.error;
  }

  if (isFinished && run.finishedAt) {
    stages.triage.finishedAt = run.finishedAt;
  }

  if (isStarted && run.startedAt) {
    stages.triage.startedAt = run.startedAt;
  }

  if (run.startedAt) {
    stages.verifier.finishedAt = run.startedAt;
  }

  return stages;
};
