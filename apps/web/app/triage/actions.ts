"use server"

import { api } from "@workspace/backend/convex/_generated/api"
import type { ExecutionHarnessProvider } from "@workspace/triage-agent"
import { getRun } from "workflow/api"

import { triageConvexClient, triageRunId } from "@/lib/triage/convex"
import { startTriageRun } from "@/lib/triage/start-run"

export type StartTriageResult =
  | { ok: true; runId: string; workflowRunId: string }
  | { ok: false; error: string }

export async function startTriage(
  jiraKey: string,
  harness: ExecutionHarnessProvider
): Promise<StartTriageResult> {
  const started = await startTriageRun(jiraKey, harness)
  if (!started.ok) {
    return { ok: false, error: started.error }
  }
  return {
    ok: true,
    runId: started.convexRunId,
    workflowRunId: started.workflowRunId,
  }
}

export type CancelTriageResult = { ok: true } | { ok: false; error: string }

export async function cancelTriage(
  convexRunId: string
): Promise<CancelTriageResult> {
  try {
    const cancelled = await triageConvexClient().mutation(
      api.runs.cancelQueued,
      { runId: triageRunId(convexRunId) }
    )
    if (!cancelled) {
      return { ok: false, error: "This run is no longer queued." }
    }

    if (cancelled.workflowRunId) {
      await getRun(cancelled.workflowRunId).cancel()
    }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: String(error) }
  }
}
