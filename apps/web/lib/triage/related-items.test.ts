import assert from "node:assert/strict";
import test from "node:test";

import type { Doc } from "@workspace/backend/convex/_generated/dataModel";

import { relatedItemGrade, relatedItemGroups } from "./related-items";

type Verdict = NonNullable<Doc<"triageRuns">["verifierVerdict"]>;
const base = {
  gate: "passed",
  rationale: "Testable.",
  sources: [],
  summary: "Ready.",
} as const;
const reference = {
  rationale: "Originating report.",
  source: "community",
  title: "Reporting totals",
  url: "https://community.dhis2.org/t/totals/12345",
} as const;

test("historical community duplicates retain their original widget and confidence", () => {
  const legacy: Verdict = {
    ...base,
    sources: [],
    relatedItems: [
      { ...reference, relation: "potential_duplicate", confidence: "medium" },
      {
        ...reference,
        relation: "related",
        confidence: "high",
        url: `${reference.url}/2`,
      },
      {
        ...reference,
        relation: "related",
        confidence: "low",
        url: `${reference.url}/3`,
      },
    ],
  };
  const groups = relatedItemGroups(legacy);
  assert.deepEqual(
    groups.map(({ title, items }) => ({ title, count: items.length })),
    [
      { title: "Potential duplicates", count: 1 },
      { title: "Related tickets", count: 1 },
    ]
  );
  assert.deepEqual(groups[0]?.items[0], legacy.relatedItems[0]);
  const first = legacy.relatedItems[0];
  assert.ok(first);
  assert.equal(relatedItemGrade(first), null);
});

test("new runs show Related A–C and use distinct criteria for the same letter", () => {
  const current: Verdict = {
    ...base,
    rubricVersion: 1,
    sources: [],
    relatedItems: [
      {
        ...reference,
        grade: "B",
        relation: "potential_duplicate",
        source: "jira",
        missingEvidence: "The earlier ticket lacks the subtotal setting.",
        url: "https://dhis2.atlassian.net/browse/DHIS2-4681",
      },
      ...(["A", "B", "C"] as const).map((grade) => ({
        ...reference,
        grade,
        relation: "related" as const,
        url: `${reference.url}/${grade}`,
      })),
    ],
  };
  const groups = relatedItemGroups(current);
  assert.deepEqual(
    groups.map(({ title, items }) => ({ title, count: items.length })),
    [
      { title: "Potential duplicates", count: 1 },
      { title: "Related", count: 3 },
    ]
  );
  const [duplicate, , analogue] = current.relatedItems;
  assert.ok(duplicate);
  assert.ok(analogue);
  assert.equal(relatedItemGrade(duplicate)?.label, "Incomplete match");
  assert.equal(relatedItemGrade(analogue)?.label, "Concrete analogue");
});

test("empty and skipped verifier runs do not create empty widgets", () => {
  assert.deepEqual(relatedItemGroups(undefined), []);
  assert.deepEqual(
    relatedItemGroups({
      ...base,
      sources: [],
      relatedItems: [],
      rubricVersion: 1,
    }),
    []
  );
});
