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

  try {
    const runId = triageRunId(convexRunId)

    if (harness === "codex") {
      const credentialPool = triageCodexCredentialPool()
      const credential = await credentialPool.acquire(runId)
      if (!credential) return false

      const claimed = await triageConvexClient().mutation(api.runs.claim, {
        runId,
      })
      if (!claimed) await credentialPool.release(runId, credential)
      return claimed
    }

    return await triageConvexClient().mutation(api.runs.claim, { runId })
  } catch (error) {
    throw new FatalError(error instanceof Error ? error.message : String(error))
  }
}
