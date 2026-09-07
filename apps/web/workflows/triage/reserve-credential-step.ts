import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";

import { convexClient } from "@/lib/convex";
import { reserveExecution } from "@/lib/reserve-execution";

export async function reserveExecutionCredential(
  convexRunId: Id<"triageRuns">,
  harness: ExecutionHarnessProvider,
  workflowToken: string
): Promise<boolean> {
  "use step";

  const client = convexClient();
  const runId = convexRunId;
  return await reserveExecution({
    runId,
    needsCredential: harness === "codex",
    inactiveMessage: `Triage run ${convexRunId} is no longer queued and cannot start.`,
    claim: async () =>
      await client.mutation(api.runs.claim, { runId, workflowToken }),
    isActive: async () => {
      const run = await client.query(api.runs.getWorkflowStatus, {
        runId,
        workflowToken,
      });
      return run.status === "queued" || run.status === "running";
    },
  });
}
