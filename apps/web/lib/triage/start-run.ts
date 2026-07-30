import {
  buildTriagePrompt,
  createConvexRunSink,
  createRun,
  ExecutionHarnessConfigurationError,
  type ExecutionHarnessProvider,
  fetchIssue,
  issueAttachments,
  resolveExecutionHarnessConfig,
  ticketFields,
  ticketSnapshot,
} from "@workspace/triage-agent"
import { api } from "@workspace/backend/convex/_generated/api"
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
  jiraKey: string,
  harness: ExecutionHarnessProvider,
  options: { sandboxName?: string } = {}
): Promise<StartTriageRunResult> {
  if (!JIRA_KEY_PATTERN.test(jiraKey)) {
    return { ok: false, error: `Invalid ticket key: ${jiraKey}` }
  }
  try {
    resolveExecutionHarnessConfig(harness)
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
      ticketSnapshot(issue),
      harness
    )

    try {
      const run = await start(triageWorkflow, [
        {
          jiraKey,
          harness,
          prompt: buildTriagePrompt(issue),
          convexRunId: runId,
          sessionId: `triage-${runId}`,
          attachments: issueAttachments(issue),
          ...(options.sandboxName ? { sandboxName: options.sandboxName } : {}),
        },
      ])
      await client.mutation(api.runs.attachWorkflow, {
        runId,
        workflowRunId: run.runId,
      })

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
