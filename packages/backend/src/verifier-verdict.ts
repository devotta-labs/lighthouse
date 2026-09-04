import type { Infer } from "convex/values";

import type { currentVerifierVerdict, verifierVerdict } from "../convex/schema";

export function normalizeVerifierVerdict(
  verdict: Infer<typeof verifierVerdict>
): Infer<typeof currentVerifierVerdict> {
  if ("relatedItems" in verdict) {
    return verdict;
  }
  const { duplicateCandidates, ...rest } = verdict;
  return {
    ...rest,
    relatedItems: duplicateCandidates.map((candidate) => ({
      ...candidate,
      relation: "potential_duplicate" as const,
    })),
  };
}
