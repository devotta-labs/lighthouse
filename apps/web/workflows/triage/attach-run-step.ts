import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { getWorkflowMetadata } from "workflow";

import { convexClient } from "@/lib/convex";

export const attachTriageWorkflow = async (
  convexRunId: Id<"triageRuns">,
  workflowToken: string
): Promise<void> => {
  "use step";

  const { workflowRunId } = getWorkflowMetadata();
  await convexClient().mutation(api.runs.attachWorkflow, {
    runId: convexRunId,
    workflowRunId,
    workflowToken,
  });
};
