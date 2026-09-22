import { reserveExecution } from "@/lib/reserve-execution";
import { serviceCaller } from "@/lib/service-caller";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

export const reserveWorkbenchExecution = async (
  input: WorkbenchTurnWorkflowInput
): Promise<boolean> => {
  "use step";

  const client = serviceCaller();

  const args = {
    turnId: input.turnId,
    workflowToken: input.workflowToken,
  };

  const data = await client.workbenchRuns.workflowData(args);

  return await reserveExecution({
    claim: async () => await client.workbenchRuns.claimTurn(args),
    inactiveMessage: `Workbench turn ${input.turnId} is no longer queued and cannot start.`,
    isActive: async () => {
      const status = await client.workbenchRuns.turnStatus(args);

      return status === "queued" || status === "running";
    },
    needsCredential: data.run.harness === "codex",
    runId: input.convexRunId,
  });
};
