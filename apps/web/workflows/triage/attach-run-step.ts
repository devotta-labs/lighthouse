import { api } from "@workspace/backend/convex/_generated/api"
import { getWorkflowMetadata } from "workflow"

import {
  triageConvexClient,
  triageRunId,
  triageWorkflowSecret,
} from "@/lib/triage/convex"

export async function attachTriageWorkflow(convexRunId: string): Promise<void> {
  "use step"

  const { workflowRunId } = getWorkflowMetadata()
  await triageConvexClient().mutation(api.runs.attachWorkflow, {
    runId: triageRunId(convexRunId),
    workflowRunId,
    workflowSecret: triageWorkflowSecret(),
  })
}
