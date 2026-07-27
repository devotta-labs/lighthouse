import type { HarnessWorkflowChunk } from "@ai-sdk/workflow-harness"
import { getWritable } from "workflow"

async function terminateStream(error: string): Promise<void> {
  const writer = getWritable<HarnessWorkflowChunk>().getWriter()
  try {
    await writer.write({ type: "error", errorText: error })
    await writer.write({ type: "finish" })
    await writer.close()
  } catch {
    try {
      writer.releaseLock()
    } catch {
      return
    }
  }
}

export async function failTriageRun({
  convexRunId,
  error,
}: {
  convexRunId: string
  error: string
}): Promise<void> {
  "use step"

  const { triageRunSink } = await import("@/lib/triage/convex")
  await triageRunSink(convexRunId).reportFailure(error)
  await terminateStream(error)
}
