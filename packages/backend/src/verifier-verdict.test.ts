import assert from "node:assert/strict";
import { test } from "node:test";

import { normalizeVerifierVerdict } from "./verifier-verdict";

test("preserves historical duplicate evidence when reading a verdict", () => {
  const candidate = {
    confidence: "medium" as const,
    rationale: "The same error appears, but the version differs.",
    snippet: "Cannot save the event.",
    source: "jira" as const,
    title: "Event save error",
    url: "https://jira.dhis2.org/browse/DHIS2-1",
  };
  const verdict = {
    duplicateCandidates: [candidate],
    gate: "passed" as const,
    rationale: "The ticket has enough steps to test.",
    sources: [{ title: candidate.title, url: candidate.url }],
    summary: "Attempt reproduction.",
  };

  const result = normalizeVerifierVerdict(verdict);

  assert.deepEqual(result, {
    gate: verdict.gate,
    rationale: verdict.rationale,
    relatedItems: [{ ...candidate, relation: "potential_duplicate" }],
    sources: verdict.sources,
    summary: verdict.summary,
  });
  assert.equal("duplicateCandidates" in result, false);
  assert.deepEqual(verdict.duplicateCandidates, [candidate]);
});

test("keeps generic code references and empty historical verdicts readable", () => {
  const verdict = {
    gate: "failed" as const,
    rationale: "The ticket does not describe observable behavior.",
    relatedItems: [
      {
        confidence: "low" as const,
        rationale: "This feature branch changes the same form.",
        relation: "related" as const,
        source: "other" as const,
        title: "Feature branch",
        url: "https://github.com/dhis2/example/tree/feature",
      },
    ],
    sources: [],
    summary: "More detail is needed.",
  };

  assert.deepEqual(normalizeVerifierVerdict(verdict), verdict);
  const { relatedItems: _relatedItems, ...rest } = verdict;
  assert.deepEqual(
    normalizeVerifierVerdict({ ...rest, duplicateCandidates: [] }),
    { ...rest, relatedItems: [] }
  );
});
