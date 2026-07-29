export type WorkflowUsageSummary = {
  readonly inputTokens?: number
  readonly outputTokens?: number
}

export type WorkflowUsageTransformer = (
  usage: unknown
) => WorkflowUsageSummary | undefined

type ReportCompatibilityError = (message: string) => void

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined
}

function nestedTotal(value: unknown): number | undefined {
  if (value == null || typeof value !== "object") return undefined
  return finiteNumber((value as { total?: unknown }).total)
}

export function transformHarnessUsageForWorkflow(
  provider: string,
  usage: unknown,
  reportCompatibilityError: ReportCompatibilityError = console.error
): WorkflowUsageSummary | undefined {
  if (usage == null || typeof usage !== "object") return undefined

  const value = usage as {
    inputTokens?: unknown
    outputTokens?: unknown
  }
  const nestedInputTokens = nestedTotal(value.inputTokens)
  const nestedOutputTokens = nestedTotal(value.outputTokens)

  if (nestedInputTokens != null || nestedOutputTokens != null) {
    reportCompatibilityError(
      `[triage ${provider}] harness usage is already nested; remove the Workflow Harness usage compatibility shim.`
    )
    return {
      ...(nestedInputTokens != null
        ? { inputTokens: nestedInputTokens }
        : {}),
      ...(nestedOutputTokens != null
        ? { outputTokens: nestedOutputTokens }
        : {}),
    }
  }

  const inputTokens = finiteNumber(value.inputTokens)
  const outputTokens = finiteNumber(value.outputTokens)
  if (inputTokens == null && outputTokens == null) return undefined

  return {
    ...(inputTokens != null ? { inputTokens } : {}),
    ...(outputTokens != null ? { outputTokens } : {}),
  }
}
