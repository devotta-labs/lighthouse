import { createHash, randomBytes } from "node:crypto"

import {
  buildTriagePrompt,
  createConvexRunSink,
  createRun,
  type ExecutionHarnessProvider,
  fetchIssue,
  issueAttachments,
  ticketFields,
  ticketSnapshot,
  triageSessionId,
} from "@workspace/triage-agent"
import { api } from "@workspace/backend/convex/_generated/api"
import { start } from "workflow/api"

import { getToken } from "@/lib/auth-server"
import { authenticatedTriageConvexClient } from "@/lib/triage/convex"
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability"
import { startHarborTriageRun } from "@/lib/triage/harbor"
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
  options: { sandboxName?: string; harborApiKey?: string } = {}
): Promise<StartTriageRunResult> {
  if (!JIRA_KEY_PATTERN.test(jiraKey)) {
    return { ok: false, error: `Invalid ticket key: ${jiraKey}` }
  }
  const harnessAvailability = await getExecutionHarnessAvailability(harness)
  if (!harnessAvailability.available) {
    return { ok: false, error: harnessAvailability.error }
  }
  if (!process.env.VERCEL_OIDC_TOKEN) {
    return {
      ok: false,
      error: "VERCEL_OIDC_TOKEN is not configured on the server.",
    }
  }

  try {
    const authToken = await getToken()
    if (!authToken && !options.harborApiKey) {
      return { ok: false, error: "Not authenticated" }
    }

    const issue = await fetchIssue(jiraKey)
    const workflowToken = randomBytes(32).toString("base64url")
    const workflowCapabilityHash = createHash("sha256")
      .update(workflowToken)
      .digest("hex")
    const client = authenticatedTriageConvexClient(authToken ?? "")
    const { runId } = options.harborApiKey
      ? await startHarborTriageRun({
          apiKey: options.harborApiKey,
          ticket: ticketFields(issue),
          ticketSnapshot: ticketSnapshot(issue),
          harness,
          workflowCapabilityHash,
        })
      : await createRun(
          client,
          ticketFields(issue),
          ticketSnapshot(issue),
          harness,
          workflowCapabilityHash
        )

    try {
      const run = await start(triageWorkflow, [
        {
          jiraKey,
          harness,
          prompt: buildTriagePrompt(issue),
          convexRunId: runId,
          sessionId: triageSessionId(runId),
          attachments: issueAttachments(issue),
          workflowToken,
          ...(options.sandboxName ? { sandboxName: options.sandboxName } : {}),
        },
      ])
      await client.mutation(api.runs.attachWorkflow, {
        runId,
        workflowRunId: run.runId,
        workflowToken,
        ...(options.sandboxName
          ? { externalSandboxName: options.sandboxName }
          : {}),
      })

      return {
        ok: true,
        convexRunId: runId,
        workflowRunId: run.runId,
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await createConvexRunSink(client, runId, workflowToken)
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
