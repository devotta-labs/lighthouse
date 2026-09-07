import { api } from "@workspace/backend/convex/_generated/api";
import { getWorkflowMetadata } from "workflow";
import { convexClient } from "@/lib/convex";

import { triageRunId } from "@/lib/triage/convex";

export async function attachTriageWorkflow(
  convexRunId: string,
  workflowToken: string
): Promise<void> {
  "use step";

  const { workflowRunId } = getWorkflowMetadata();
  await convexClient().mutation(api.runs.attachWorkflow, {
    runId: triageRunId(convexRunId),
    workflowRunId,
    workflowToken,
  });
}
