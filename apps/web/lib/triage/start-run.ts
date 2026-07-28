import {
  buildTriagePrompt,
  createConvexRunSink,
  createRun,
  ExecutionHarnessConfigurationError,
  fetchIssue,
  issueAttachments,
  resolveExecutionHarnessConfig,
  ticketFields,
  ticketSnapshot,
} from "@workspace/triage-agent"
import { start } from "workflow/api"

import { triageConvexClient } from "@/lib/triage/convex"
import { triageWorkflow } from "@/workflows/triage/workflow"

const JIRA_KEY_PATTERN = /^DHIS2-\d+$/

export type StartTriageRunResult =
  | {
      ok: true
      convexRunId: string
      workflowRunId: string
    }
  | { ok: false; error: string }

export async function startTriageRun(
  jiraKey: string
): Promise<StartTriageRunResult> {
  if (!JIRA_KEY_PATTERN.test(jiraKey)) {
    return { ok: false, error: `Invalid ticket key: ${jiraKey}` }
  }
  try {
    resolveExecutionHarnessConfig()
  } catch (error) {
    if (error instanceof ExecutionHarnessConfigurationError) {
      return { ok: false, error: error.message }
    }
    throw error
  }
  if (!process.env.VERCEL_OIDC_TOKEN) {
    return {
      ok: false,
      error: "VERCEL_OIDC_TOKEN is not configured on the server.",
    }
  }

  try {
    const issue = await fetchIssue(jiraKey)
    const client = triageConvexClient()
    const { runId } = await createRun(
      client,
      ticketFields(issue),
      ticketSnapshot(issue)
    )

    try {
      const run = await start(triageWorkflow, [
        {
          jiraKey,
          prompt: buildTriagePrompt(issue),
          convexRunId: runId,
          sessionId: `triage-${runId}`,
          attachments: issueAttachments(issue),
        },
      ])

      return {
        ok: true,
        convexRunId: runId,
        workflowRunId: run.runId,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await createConvexRunSink(client, runId)
        .reportFailure(`Workflow launch failed: ${message}`)
        .catch((reportError) => {
          console.error(
            `[triage ${jiraKey}] Failed to record workflow launch failure:`,
            reportError
          )
        })
      return { ok: false, error: message }
    }
  } catch (error) {
    return { ok: false, error: String(error) }
  }
}
