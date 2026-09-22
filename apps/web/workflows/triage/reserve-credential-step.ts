import type { ExecutionHarnessProvider } from "@workspace/triage-agent";

import { reserveExecution } from "@/lib/reserve-execution";
import { serviceCaller } from "@/lib/service-caller";

export const reserveExecutionCredential = async (
  convexRunId: string,
  harness: ExecutionHarnessProvider,
  workflowToken: string
): Promise<boolean> => {
  "use step";

  const caller = serviceCaller();
  const runId = convexRunId;

  return await reserveExecution({
    claim: async () => await caller.runs.claim({ runId, workflowToken }),
    inactiveMessage: `Triage run ${convexRunId} is no longer queued and cannot start.`,
    isActive: async () => {
      const run = await caller.runs.getWorkflowStatus({
        runId,
        workflowToken,
      });

      return run.status === "queued" || run.status === "running";
    },
    needsCredential: harness === "codex",
    runId,
  });
};
