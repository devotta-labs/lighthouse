import type { GraderResult } from "./types.ts";

const roundPercentage = (value: number): number =>
  Math.round(value * 100) / 100;

export const percentageFromCounts = (total: number, failed: number): number => {
  if (total <= 0) {
    return 100;
  }

  return roundPercentage((Math.max(0, total - failed) / total) * 100);
};

export const comparisonResult = (input: {
  id: string;
  total: number;
  failed: number;
  rows: string[];
  requiredForPass?: boolean;
}): GraderResult => ({
  gate: false,
  id: input.id,
  requiredForPass: input.requiredForPass ?? true,
  rows: input.rows,
  score: percentageFromCounts(input.total, input.failed),
  weight: input.total,
});

export const binaryResult = (input: {
  id: string;
  passed: boolean;
  row: string;
  weight?: number;
  gate?: boolean;
  requiredForPass?: boolean;
}): GraderResult => ({
  gate: input.gate ?? false,
  id: input.id,
  requiredForPass: input.requiredForPass ?? true,
  rows: [input.row],
  score: input.passed ? 100 : 0,
  weight: input.weight ?? 1,
});
