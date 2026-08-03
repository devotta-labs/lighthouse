import { triageSessionId } from "@workspace/triage-agent"

export type CancellationClaim = {
  workflowRunId: string | null
  externalSandboxName: string | null
  started: boolean
}

type CancellationDependencies = {
  cancelWorkflow: (workflowRunId: string) => Promise<void>
  destroySandbox: (sessionId: string) => Promise<void>
  stopExternalSandbox: (name: string) => Promise<void>
}

function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const value = error as {
    status?: unknown
    statusCode?: unknown
    response?: { status?: unknown }
  }
  if (typeof value.response?.status === "number") {
    return value.response.status
  }
  if (typeof value.statusCode === "number") return value.statusCode
  if (typeof value.status === "number") return value.status
  return undefined
}

function codeOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const code = (error as { code?: unknown }).code
  return typeof code === "string" ? code : undefined
}

function nameOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined
  const name = (error as { name?: unknown }).name
  return typeof name === "string" ? name : undefined
}

function isMissingResource(error: unknown): boolean {
  const status = statusOf(error)
  if (status !== undefined) return status === 404 || status === 410
  const name = nameOf(error)
  if (
    name === "WorkflowRunNotFoundError" ||
    name === "WorkflowRunCancelledError"
  ) {
    return true
  }
  const code = codeOf(error)
  if (code !== undefined) {
    return (
      code === "WORKFLOW_RUN_NOT_FOUND" || code === "workflow_run_not_found"
    )
  }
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
  const { workflowRunId, externalSandboxName, started } = claim
  if (workflowRunId) {
    await tolerateMissing(() => dependencies.cancelWorkflow(workflowRunId))
  }
  if (externalSandboxName) {
    await tolerateMissing(() =>
      dependencies.stopExternalSandbox(externalSandboxName)
    )
  } else if (started) {
    await tolerateMissing(() =>
      dependencies.destroySandbox(triageSessionId(runId))
    )
  }
}
