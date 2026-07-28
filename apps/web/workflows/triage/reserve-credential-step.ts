import { createExecutionHarnessFromEnvironment } from "@workspace/triage-agent"
import { FatalError } from "workflow"

import { triageCodexCredentialPool, triageRunId } from "@/lib/triage/convex"

export async function reserveExecutionCredential(
  convexRunId: string
): Promise<boolean> {
  "use step"

  try {
    const executionHarness = createExecutionHarnessFromEnvironment()
    if (executionHarness.provider !== "codex") return true

    return (
      (await triageCodexCredentialPool().acquire(triageRunId(convexRunId))) !=
      null
    )
  } catch (error) {
    throw new FatalError(error instanceof Error ? error.message : String(error))
  }
}
