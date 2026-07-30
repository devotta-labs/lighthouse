import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import {
  createCodexCredentialPool,
  createConvexClient,
  createConvexRunSink,
  type TriageRunSink,
} from "@workspace/triage-agent"
import { FatalError } from "workflow"

const DEFAULT_CONVEX_URL = "http://127.0.0.1:3210"

export function triageConvexClient() {
  return createConvexClient(process.env.CONVEX_URL ?? DEFAULT_CONVEX_URL)
}

export function authenticatedTriageConvexClient(authToken: string) {
  return createConvexClient(
    process.env.CONVEX_URL ?? DEFAULT_CONVEX_URL,
    authToken
  )
}

export function triageRunId(convexRunId: string): Id<"triageRuns"> {
  return convexRunId as Id<"triageRuns">
}

export function triageRunSink(convexRunId: string): TriageRunSink {
  return createConvexRunSink(
    triageConvexClient(),
    triageRunId(convexRunId),
    triageWorkflowSecret()
  )
}

export function triageWorkflowSecret() {
  const secret =
    process.env.TRIAGE_WORKFLOW_SECRET ??
    process.env.CODEX_CREDENTIAL_POOL_SECRET
  if (!secret) {
    throw new FatalError("TRIAGE_WORKFLOW_SECRET is not configured")
  }
  return secret
}

export function triageCodexCredentialPool() {
  const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET
  if (!secret) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured")
  }
  return createCodexCredentialPool(triageConvexClient(), secret)
}
