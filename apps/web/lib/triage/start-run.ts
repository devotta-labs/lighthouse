import { api } from "@workspace/backend/convex/_generated/api"
import {
  buildTriagePrompt,
  createRun,
  fetchIssue,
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
  if (!process.env.CLAUDE_CODE_OAUTH_TOKEN) {
    return {
      ok: false,
      error: "CLAUDE_CODE_OAUTH_TOKEN is not configured on the server.",
    }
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

    const run = await start(triageWorkflow, [
      {
        jiraKey,
        prompt: buildTriagePrompt(issue),
        convexRunId: runId,
        sessionId: `triage-${runId}`,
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
    return { ok: false, error: String(error) }
  }
}
