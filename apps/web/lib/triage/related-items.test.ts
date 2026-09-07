import assert from "node:assert/strict";
import test from "node:test";

import type { Doc } from "@workspace/backend/convex/_generated/dataModel";

import { relatedItemCategory, relatedItemGroups } from "./related-items";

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
  assert.equal(relatedItemCategory(first), null);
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
  assert.equal(relatedItemCategory(duplicate)?.label, "Incomplete evidence");
  assert.equal(
    relatedItemCategory(analogue)?.label,
    "Closely related experience"
  );
});

test("duplicate C stays in Potential duplicates with its distinct conflict explanation", () => {
  const conflict = {
    ...reference,
    grade: "C",
    relation: "potential_duplicate",
    source: "jira",
    url: "https://dhis2.atlassian.net/browse/DHIS2-4681",
    rationale: "Both reports fail on the same saved table.",
    conflictingEvidence:
      "The symptoms match, but the reports claim different causes that remain unverified.",
  } as const;
  const groups = relatedItemGroups({
    ...base,
    rubricVersion: 1,
    sources: [],
    relatedItems: [conflict],
  });
  assert.equal(groups.length, 1);
  assert.equal(groups[0]?.title, "Potential duplicates");
  assert.deepEqual(groups[0]?.items, [conflict]);
  assert.equal(relatedItemCategory(conflict)?.label, "Conflicting evidence");
  assert.equal(
    relatedItemCategory({ ...reference, grade: "C", relation: "related" })
      ?.label,
    "Relevant guidance"
  );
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
