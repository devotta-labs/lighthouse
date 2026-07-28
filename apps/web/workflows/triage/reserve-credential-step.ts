import { api } from "@workspace/backend/convex/_generated/api"
import type { ExecutionHarnessProvider } from "@workspace/triage-agent"
import { FatalError } from "workflow"

import {
  triageCodexCredentialPool,
  triageConvexClient,
  triageRunId,
} from "@/lib/triage/convex"

export async function reserveExecutionCredential(
  convexRunId: string,
  harness: ExecutionHarnessProvider
): Promise<boolean> {
  "use step"

  const runId = triageRunId(convexRunId)

  if (harness !== "codex") {
    return await triageConvexClient().mutation(api.runs.claim, { runId })
  }

  let credentialPool: ReturnType<typeof triageCodexCredentialPool>
  try {
    credentialPool = triageCodexCredentialPool()
  } catch (error) {
    throw new FatalError(error instanceof Error ? error.message : String(error))
  }

  const credential = await credentialPool.acquire(runId)
  if (!credential) return false

  try {
    const claimed = await triageConvexClient().mutation(api.runs.claim, {
      runId,
    })
    if (!claimed) await credentialPool.release(runId, credential)
    return claimed
  } catch (error) {
    await credentialPool.release(runId, credential).catch(() => {})
    throw error
  }
}
