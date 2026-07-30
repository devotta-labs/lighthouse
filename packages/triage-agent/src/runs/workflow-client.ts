import { WorkflowChatTransport } from "@ai-sdk/workflow"
import type { InferUIMessageChunk } from "ai"

import type { TriageUIMessage } from "../agent/triage-agent.ts"
import type { ExecutionHarnessProvider } from "../harness/index.ts"

export type TriageUIMessageChunk = InferUIMessageChunk<TriageUIMessage>

export const DEFAULT_APP_URL = "http://localhost:3000"

export type StartedWorkflowRun = {
  convexRunId: string
  workflowRunId: string
}

export type TailWorkflowRunOptions = {
  appUrl: string
  workflowRunId: string
  startIndex?: number
  abortSignal?: AbortSignal
}

export type WorkflowRunResult = {
  result: {
    sessionId: string
    finishReason: string
    usage?: {
      inputTokens?: number
      outputTokens?: number
    }
  }
  createdAt: string
  startedAt?: string
  completedAt?: string
}

export function resolveAppUrl(): string {
  return (process.env.TRIAGE_APP_URL ?? DEFAULT_APP_URL).replace(/\/+$/, "")
}

export function triageRunUrl(appUrl: string, convexRunId: string): string {
  return `${appUrl}/triage/runs/${convexRunId}`
}

export async function requestApp(
  ...args: Parameters<typeof fetch>
): Promise<Response> {
  try {
    const [input, init] = args
    const headers = new Headers(
      input instanceof Request ? input.headers : undefined
    )
    new Headers(init?.headers).forEach((value, key) => {
      headers.set(key, value)
    })
    const workflowSecret =
      process.env.TRIAGE_WORKFLOW_SECRET ??
      process.env.CODEX_CREDENTIAL_POOL_SECRET
    if (workflowSecret && !headers.has("authorization")) {
      headers.set("authorization", `Bearer ${workflowSecret}`)
    }
    return await fetch(input, { ...init, headers })
  } catch (cause) {
    throw new Error(
      `Could not reach the triage app at ${String(args[0])}. Start it with \`pnpm dev\` or point TRIAGE_APP_URL at a running deployment. (${String(cause)})`
    )
  }
}

function jsonErrorField(body: string): string | undefined {
  try {
    const parsed = JSON.parse(body) as { error?: unknown }
    return typeof parsed.error === "string" ? parsed.error : undefined
  } catch {
    return undefined
  }
}

async function responseError(response: Response): Promise<string> {
  const body = await response.text().catch(() => "")
  return jsonErrorField(body) ?? (body || response.statusText)
}

export async function startWorkflowRun({
  appUrl,
  jiraKey,
  harness,
  sandboxName,
  bearerToken,
}: {
  appUrl: string
  jiraKey: string
  harness: ExecutionHarnessProvider
  sandboxName?: string
  bearerToken?: string
}): Promise<StartedWorkflowRun> {
  const response = await requestApp(`${appUrl}/api/triage/runs`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(bearerToken ? { authorization: `Bearer ${bearerToken}` } : {}),
    },
    body: JSON.stringify({ jiraKey, harness, sandboxName }),
  })

  if (!response.ok) {
    throw new Error(
      `Starting a triage run for ${jiraKey} failed (${response.status}): ${await responseError(response)}`
    )
  }

  const body = (await response.json()) as {
    convexRunId?: unknown
    workflowRunId?: unknown
  }
  const convexRunId =
    typeof body.convexRunId === "string" ? body.convexRunId : undefined
  const workflowRunId =
    typeof body.workflowRunId === "string" ? body.workflowRunId : undefined

  if (!convexRunId || !workflowRunId) {
    throw new Error(
      `The triage app did not return run ids for ${jiraKey}: ${JSON.stringify(body)}`
    )
  }

  return { convexRunId, workflowRunId }
}

export async function tailWorkflowRun({
  appUrl,
  workflowRunId,
  startIndex = 0,
  abortSignal,
}: TailWorkflowRunOptions): Promise<ReadableStream<TriageUIMessageChunk>> {
  const transport = new WorkflowChatTransport<TriageUIMessage>({
    api: `${appUrl}/api/triage/runs`,
    fetch: requestApp,
  })

  const stream = await transport.reconnectToStream({
    chatId: workflowRunId,
    startIndex,
    abortSignal,
  })

  if (!stream) {
    throw new Error(`No stream available for workflow run ${workflowRunId}.`)
  }

  return stream
}

export async function fetchWorkflowRunResult({
  appUrl,
  workflowRunId,
}: {
  appUrl: string
  workflowRunId: string
}): Promise<WorkflowRunResult> {
  const response = await requestApp(
    `${appUrl}/api/triage/runs/${workflowRunId}/result`
  )
  if (!response.ok) {
    throw new Error(
      `Reading workflow result ${workflowRunId} failed (${response.status}): ${await responseError(response)}`
    )
  }
  return (await response.json()) as WorkflowRunResult
}
