import type { GraderResult } from "./types.ts"

function roundPercentage(value: number): number {
  return Math.round(value * 100) / 100
}

export function percentageFromCounts(total: number, failed: number): number {
  if (total <= 0) return 100
  return roundPercentage((Math.max(0, total - failed) / total) * 100)
}

export function comparisonResult(input: {
  id: string
  total: number
  failed: number
  rows: string[]
  requiredForPass?: boolean
}): GraderResult {
  return {
    id: input.id,
    score: percentageFromCounts(input.total, input.failed),
    weight: input.total,
    requiredForPass: input.requiredForPass ?? true,
    gate: false,
    rows: input.rows,
  }
}

export function binaryResult(input: {
  id: string
  passed: boolean
  row: string
  weight?: number
  gate?: boolean
  requiredForPass?: boolean
}): GraderResult {
  return {
    id: input.id,
    score: input.passed ? 100 : 0,
    weight: input.weight ?? 1,
    requiredForPass: input.requiredForPass ?? true,
    gate: input.gate ?? false,
    rows: [input.row],
  }
}
