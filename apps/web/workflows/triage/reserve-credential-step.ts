import { api } from "@workspace/backend/convex/_generated/api";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { convexClient } from "@/lib/convex";
import { reserveExecution } from "@/lib/reserve-execution";
import { triageRunId } from "@/lib/triage/convex";

export async function reserveExecutionCredential(
  convexRunId: string,
  harness: ExecutionHarnessProvider,
  workflowToken: string
): Promise<boolean> {
  "use step";

  const client = convexClient();
  const runId = triageRunId(convexRunId);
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
