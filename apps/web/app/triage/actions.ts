"use server"

import { startTriageRun } from "@/lib/triage/start-run"

export type StartTriageResult =
  | { ok: true; runId: string; workflowRunId: string }
  | { ok: false; error: string }

export async function startTriage(jiraKey: string): Promise<StartTriageResult> {
  const started = await startTriageRun(jiraKey)
  if (!started.ok) {
    return { ok: false, error: started.error }
  }
  return {
    ok: true,
    runId: started.convexRunId,
    workflowRunId: started.workflowRunId,
  }
}
