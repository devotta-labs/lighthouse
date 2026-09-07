import { api } from "@workspace/backend/convex/_generated/api";
import { convexClient } from "@/lib/convex";
import { reserveExecution } from "@/lib/reserve-execution";
import { workbenchRunId, workbenchTurnId } from "@/lib/workbench/convex";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

export async function reserveWorkbenchExecution(
  input: WorkbenchTurnWorkflowInput
): Promise<boolean> {
  "use step";

  const client = convexClient();
  const args = {
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  };
  const data = await client.query(api.workbenchRuns.workflowData, args);
  return await reserveExecution({
    runId: workbenchRunId(input.convexRunId),
    needsCredential: data.run.harness === "codex",
    inactiveMessage: `Workbench turn ${input.turnId} is no longer queued and cannot start.`,
    claim: async () => await client.mutation(api.workbenchRuns.claimTurn, args),
    isActive: async () => {
      const status = await client.query(api.workbenchRuns.turnStatus, args);
      return status === "queued" || status === "running";
    },
  });
}
