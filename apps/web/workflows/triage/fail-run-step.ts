import type { HarnessWorkflowChunk } from "@ai-sdk/workflow-harness";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { getWritable } from "workflow";

import { triageRunSink } from "@/lib/triage/convex";
import type { TriageStage } from "@/workflows/triage/control-plane-step";

const terminateStream = async (
  failure: string,
  stage: TriageStage
): Promise<void> => {
  const writer = getWritable<HarnessWorkflowChunk>({
    namespace: stage,
  }).getWriter();

  try {
    await writer.write({ errorText: failure, type: "error" });
    await writer.write({ type: "finish" });
    await writer.close();
  } catch (error) {
    try {
      await writer.abort(error);
    } catch {
      // Cleanup is best effort; the caller handles the primary failure.
    }
  } finally {
    try {
      writer.releaseLock();
    } catch {
      // The stream implementation already released the writer lock.
    }
  }
};

export const failTriageRun = async ({
  convexRunId,
  workflowToken,
  error: failure,
  stage,
}: {
  convexRunId: Id<"triageRuns">;
  workflowToken: string;
  error: string;
  stage: TriageStage;
}): Promise<void> => {
  "use step";

  let reportError: unknown;

  try {
    await triageRunSink(convexRunId, workflowToken, stage).reportFailure(
      failure
    );
  } catch (error) {
    reportError = error;
  } finally {
    await terminateStream(failure, stage);
  }

  if (reportError) {
    throw reportError;
  }
};
