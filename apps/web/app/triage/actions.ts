"use server"

import {
  buildTriagePrompt,
  createConvexClient,
  createConvexRunSink,
  createRun,
  fetchIssue,
  runTriageAgent,
  ticketFields,
  ticketSnapshot,
} from "@workspace/triage-agent"

export type StartTriageResult =
  | { ok: true; runId: string }
  | { ok: false; error: string }

export async function startTriage(jiraKey: string): Promise<StartTriageResult> {
  if (!/^DHIS2-\d+$/.test(jiraKey)) {
    return { ok: false, error: `Invalid ticket key: ${jiraKey}` }
  }

  const oauthToken = process.env.CLAUDE_CODE_OAUTH_TOKEN
  if (!oauthToken) {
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
  const convexUrl = process.env.CONVEX_URL ?? "http://127.0.0.1:3210"

  try {
    const issue = await fetchIssue(jiraKey)
    const client = createConvexClient(convexUrl)
    const { runId } = await createRun(
      client,
      ticketFields(issue),
      ticketSnapshot(issue)
    )

    const sink = createConvexRunSink(client, runId)
    void runTriageAgent({
      oauthToken,
      sink,
      prompt: buildTriagePrompt(issue),
      onPart: (part) => {
        if (part.type === "tool-call") {
          console.log(`[triage ${jiraKey}] tool-call ${part.tool}`)
        } else if (part.type === "error" || part.type === "tool-error") {
          console.error(`[triage ${jiraKey}] ${part.type}: ${part.error}`)
        }
      },
    }).catch((error) => {
      console.error(`[triage ${jiraKey}] run failed:`, error)
    })

    return { ok: true, runId }
  } catch (error) {
    return { ok: false, error: String(error) }
  }
}
