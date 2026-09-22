import { eq } from "drizzle-orm";

import type { Db } from "../db/client";
import { triageRuns, workbenchTurns } from "../db/schema";

type TriageStageName = "triage" | "verifier";

export const isWorkbenchTurnSettled = async (
  db: Db,
  turnId: string
): Promise<boolean> => {
  const [turn] = await db
    .select({ status: workbenchTurns.status })
    .from(workbenchTurns)
    .where(eq(workbenchTurns.id, turnId))
    .limit(1);

  return turn === undefined || !["queued", "running"].includes(turn.status);
};

export const isTriageStageSettled = async (
  db: Db,
  workflowRunId: string,
  stage: TriageStageName
): Promise<boolean> => {
  const [run] = await db
    .select({ stages: triageRuns.stages, status: triageRuns.status })
    .from(triageRuns)
    .where(eq(triageRuns.workflowRunId, workflowRunId))
    .limit(1);

  if (
    run === undefined ||
    run.status === "succeeded" ||
    run.status === "failed"
  ) {
    return true;
  }

  return !["pending", "running"].includes(run.stages[stage].status);
};
