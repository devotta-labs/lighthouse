import { api } from "@workspace/backend/convex/_generated/api"
import type { ExecutionHarnessProvider } from "@workspace/triage-agent"
import type { FunctionReturnType } from "convex/server"
import { FatalError } from "workflow"

import {
  triageCodexCredentialPool,
  triageConvexClient,
  triageRunId,
  triageWorkflowSecret,
} from "@/lib/triage/convex"

function resolveClaim(
  claim: FunctionReturnType<typeof api.runs.claim>,
  convexRunId: string
): boolean {
  if (claim === "not_queued") {
    throw new FatalError(
      `Triage run ${convexRunId} is no longer queued and cannot start.`
    )
  }
  return claim === "claimed"
}

export async function reserveExecutionCredential(
  convexRunId: string,
  harness: ExecutionHarnessProvider
): Promise<boolean> {
  "use step"

  const runId = triageRunId(convexRunId)
  const workflowSecret = triageWorkflowSecret()

  if (harness !== "codex") {
    const claim = await triageConvexClient().mutation(api.runs.claim, {
      runId,
      workflowSecret,
    })
    return resolveClaim(claim, convexRunId)
  }

  let credentialPool: ReturnType<typeof triageCodexCredentialPool>
  try {
    credentialPool = triageCodexCredentialPool()
  } catch (error) {
    throw new FatalError(error instanceof Error ? error.message : String(error))
  }

  const credential = await credentialPool.acquire(runId)
  if (!credential) {
    const run = await triageConvexClient().query(api.runs.get, {
      runId,
      workflowSecret,
    })
    if (!run || (run.status !== "queued" && run.status !== "running")) {
      throw new FatalError(
        `Triage run ${convexRunId} is no longer queued and cannot start.`
      )
    }
    return false
  }

  let claim: FunctionReturnType<typeof api.runs.claim>
  try {
    claim = await triageConvexClient().mutation(api.runs.claim, {
      runId,
      workflowSecret,
    })
  } catch (error) {
    await credentialPool.release(runId, credential).catch(() => {})
    throw error
  }
  if (claim !== "claimed") await credentialPool.release(runId, credential)
  return resolveClaim(claim, convexRunId)
}
