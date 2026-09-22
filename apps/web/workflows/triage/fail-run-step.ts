import type { HarnessWorkflowChunk } from "@ai-sdk/workflow-harness";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { getWritable } from "workflow";

import { captureTerminalFailure } from "@/lib/telemetry/harness";
import { triageRunSink } from "@/lib/triage/convex";
import type { TriageStage } from "@/workflows/triage/control-plane-step";

async function terminateStream(
  error: string,
  stage: TriageStage
): Promise<void> {
  const writer = getWritable<HarnessWorkflowChunk>({
    namespace: stage,
  }).getWriter();
  try {
    await writer.write({ errorText: error, type: "error" });
    await writer.write({ type: "finish" });
    await writer.close();
  } catch (cause) {
    await writer.abort(cause).catch(() => {});
  } finally {
    try {
      writer.releaseLock();
    } catch {
      // The stream implementation already released the writer lock.
    }
  }
}

export async function failTriageRun({
  convexRunId,
  workflowToken,
  error,
  stage,
}: {
  convexRunId: Id<"triageRuns">;
  workflowToken: string;
  error: string;
  stage: TriageStage;
}): Promise<void> {
  "use step";

  await captureTerminalFailure(
    { target: convexRunId, workflowToken, stage },
    error
  );

  let reportError: unknown;
  try {
    await triageRunSink(convexRunId, workflowToken, stage).reportFailure(error);
  } catch (cause) {
    reportError = cause;
  } finally {
    await terminateStream(error, stage);
  }

  if (reportError) {
    throw reportError;
  }
}
