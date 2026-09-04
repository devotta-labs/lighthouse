// Used only by the temporary deployment migration, never by application readers.
export function migrateVerifierVerdict(verdict) {
  if (!(verdict && "duplicateCandidates" in verdict)) {
    return null;
  }
  if ("relatedItems" in verdict) {
    throw new Error("Verdict contains both old and new relation fields");
  }
  const { duplicateCandidates, ...rest } = verdict;
  return {
    ...rest,
    relatedItems: duplicateCandidates.map((candidate) => ({
      ...candidate,
      relation: "potential_duplicate",
    })),
  };
}
