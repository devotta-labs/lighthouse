import { api } from "@workspace/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { FatalError } from "workflow";

import {
  workbenchConvexClient,
  workbenchCredentialPool,
  workbenchRunId,
  workbenchTurnId,
} from "@/lib/workbench/convex";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

const resolveClaim = (
  claim: FunctionReturnType<typeof api.workbenchRuns.claimTurn>,
  turnId: string
): boolean => {
  if (claim === "not_queued") {
    throw new FatalError(
      `Workbench turn ${turnId} is no longer queued and cannot start.`
    );
  }
  return claim === "claimed";
};

export async function reserveWorkbenchExecution(
  input: WorkbenchTurnWorkflowInput
): Promise<boolean> {
  "use step";

  const client = workbenchConvexClient();
  const turnId = workbenchTurnId(input.turnId);
  const data = await client.query(api.workbenchRuns.workflowData, {
    turnId,
    workflowToken: input.workflowToken,
  });

  if (data.run.harness !== "codex") {
    const claim = await client.mutation(api.workbenchRuns.claimTurn, {
      turnId,
      workflowToken: input.workflowToken,
    });
    return resolveClaim(claim, input.turnId);
  }

  let credentialPool: ReturnType<typeof workbenchCredentialPool>;
  try {
    credentialPool = workbenchCredentialPool();
  } catch (error) {
    const fatalError = new FatalError(
      error instanceof Error ? error.message : String(error)
    );
    fatalError.cause = error;
    throw fatalError;
  }

  const runId = workbenchRunId(input.convexRunId);
  const credential = await credentialPool.acquire(runId);
  if (!credential) {
    const status = await client.query(api.workbenchRuns.turnStatus, {
      turnId,
      workflowToken: input.workflowToken,
    });
    if (status !== "queued" && status !== "running") {
      throw new FatalError(
        `Workbench turn ${input.turnId} is no longer queued and cannot start.`
      );
    }
    return false;
  }

  let claim: FunctionReturnType<typeof api.workbenchRuns.claimTurn>;
  try {
    claim = await client.mutation(api.workbenchRuns.claimTurn, {
      turnId,
      workflowToken: input.workflowToken,
    });
  } catch (error) {
    await credentialPool.release(runId, credential).catch(() => undefined);
    throw error;
  }
  if (claim !== "claimed") {
    await credentialPool.release(runId, credential);
  }
  return resolveClaim(claim, input.turnId);
}
