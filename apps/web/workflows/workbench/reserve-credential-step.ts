import { api } from "@workspace/backend/convex/_generated/api";

import { convexClient } from "@/lib/convex";
import { reserveExecution } from "@/lib/reserve-execution";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

export const reserveWorkbenchExecution = async (
  input: WorkbenchTurnWorkflowInput
): Promise<boolean> => {
  "use step";

  const client = convexClient();

  const args = {
    turnId: input.turnId,
    workflowToken: input.workflowToken,
  };

  const data = await client.query(api.workbenchRuns.workflowData, args);

  return await reserveExecution({
    claim: async () => await client.mutation(api.workbenchRuns.claimTurn, args),
    inactiveMessage: `Workbench turn ${input.turnId} is no longer queued and cannot start.`,
    isActive: async () => {
      const status = await client.query(api.workbenchRuns.turnStatus, args);

      return status === "queued" || status === "running";
    },
    needsCredential: data.run.harness === "codex",
    runId: input.convexRunId,
  });
};
