import { getWorkflowMetadata } from "workflow";

import { serviceCaller } from "@/lib/service-caller";

export const attachTriageWorkflow = async (
  convexRunId: string,
  workflowToken: string
): Promise<void> => {
  "use step";

  const { workflowRunId } = getWorkflowMetadata();
  await serviceCaller().runs.attachWorkflow({
    runId: convexRunId,
    workflowRunId,
    workflowToken,
  });
};
