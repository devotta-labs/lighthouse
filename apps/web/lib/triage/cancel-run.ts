import { triageSessionId } from "@workspace/triage-agent"

export type CancellationClaim = {
  workflowRunId: string | null
  externalSandboxName: string | null
}

type CancellationDependencies = {
  cancelWorkflow: (workflowRunId: string) => Promise<void>
  destroySandbox: (sessionId: string) => Promise<void>
  stopExternalSandbox: (name: string) => Promise<void>
}

function isMissingResource(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /\b404\b|not found|does not exist|already (?:deleted|stopped|cancelled)/i.test(
    message
  )
}

async function tolerateMissing(operation: () => Promise<void>): Promise<void> {
  try {
    await operation()
  } catch (error) {
    if (!isMissingResource(error)) throw error
  }
}

export async function teardownTriageRun(
  runId: string,
  claim: CancellationClaim,
  dependencies: CancellationDependencies
): Promise<void> {
  const { workflowRunId, externalSandboxName } = claim
  if (workflowRunId) {
    await tolerateMissing(() => dependencies.cancelWorkflow(workflowRunId))
  }
  if (externalSandboxName) {
    await tolerateMissing(() =>
      dependencies.stopExternalSandbox(externalSandboxName)
    )
  } else {
    await tolerateMissing(() =>
      dependencies.destroySandbox(triageSessionId(runId))
    )
  }
}
