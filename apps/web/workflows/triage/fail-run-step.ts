import type { HarnessWorkflowChunk } from "@ai-sdk/workflow-harness"
import { getWritable } from "workflow"

import { triageRunSink } from "@/lib/triage/convex"

async function terminateStream(error: string): Promise<void> {
  const writer = getWritable<HarnessWorkflowChunk>().getWriter()
  try {
    await writer.write({ type: "error", errorText: error })
    await writer.write({ type: "finish" })
    await writer.close()
  } catch (cause) {
    await writer.abort(cause).catch(() => {})
  } finally {
    try {
      writer.releaseLock()
    } catch {
      // The stream implementation already released the writer lock.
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

  let reportError: unknown
  try {
    await triageRunSink(convexRunId).reportFailure(error)
  } catch (cause) {
    reportError = cause
  } finally {
    await terminateStream(error)
  }

  if (reportError) throw reportError
}

export async function ensureTriageRunReported({
  convexRunId,
  jiraKey,
}: {
  convexRunId: string
  jiraKey: string
}): Promise<void> {
  "use step"

  await triageRunSink(convexRunId).reportFailure(
    `Triage agent for ${jiraKey} finished without submitting a result.`
  )
}
