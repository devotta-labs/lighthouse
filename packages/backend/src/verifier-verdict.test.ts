import assert from "node:assert/strict";
import test from "node:test";

import { convexToZod } from "convex-helpers/server/zod4";
import { z } from "zod";

import { verifierVerdict } from "../convex/schema";
import {
  gradedRelatedItemSchema,
  gradedVerifierVerdictSchema,
  validateGradedVerifierVerdict,
} from "./verifier-verdict";

const duplicate = {
  grade: "A",
  rationale:
    "Both reports describe NaN subtotals for the same metrics and layout.",
  relation: "potential_duplicate",
  source: "jira",
  title: "NaN subtotals",
  url: "https://dhis2.atlassian.net/browse/DHIS2-4681",
} as const;

const community = {
  grade: "A",
  rationale:
    "The originating community report links to DHIS2-22013 and supplies the saved pivot table needed to reproduce the incident.",
  relation: "related",
  source: "community",
  title: "How does PIVOT Table calculate the row-total?",
  url: "https://community.dhis2.org/t/pivot-totals/12345",
} as const;

function verdict(relatedItems: unknown[]) {
  return {
    gate: "passed",
    rationale:
      "The ticket identifies the metrics, layout, and observed failure.",
    relatedItems,
    rubricVersion: 1,
    sources: [duplicate, community].map(({ title, url }) => ({ title, url })),
    summary: "The ticket contains enough information to attempt reproduction.",
  };
}

test("an originating community post is accepted in Related, never as a duplicate", () => {
  assert.ok(gradedRelatedItemSchema.safeParse(community).success);
  assert.equal(
    gradedRelatedItemSchema.safeParse({
      ...community,
      relation: "potential_duplicate",
    }).success,
    false
  );
  assert.equal(
    gradedRelatedItemSchema.safeParse({
      ...community,
      relation: "potential_duplicate",
      source: "jira",
    }).success,
    false
  );
});

test("a duplicate must point to a canonical Jira issue, not a lookalike or search", () => {
  assert.ok(gradedRelatedItemSchema.safeParse(duplicate).success);
  for (const url of [
    "https://dhis2.atlassian.net.evil.example/browse/DHIS2-4681",
    "https://dhis2.atlassian.net@community.dhis2.org/browse/DHIS2-4681",
    "https://dhis2.atlassian.net/issues/?jql=totals",
  ]) {
    assert.equal(
      gradedRelatedItemSchema.safeParse({ ...duplicate, url }).success,
      false
    );
  }
});

test("incomplete duplicate matches require explicit nonempty missing evidence", () => {
  for (const missingEvidence of [undefined, "", "   "]) {
    assert.equal(
      gradedRelatedItemSchema.safeParse({
        ...duplicate,
        grade: "B",
        missingEvidence,
      }).success,
      false
    );
  }
  assert.ok(
    gradedRelatedItemSchema.safeParse({
      ...duplicate,
      grade: "B",
      missingEvidence:
        "The earlier Jira ticket does not identify the subtotal settings.",
    }).success
  );
});

test("B accepts decisive missing information beyond reproduction steps", () => {
  const input = verdict([
    {
      ...duplicate,
      grade: "B",
      missingEvidence:
        "The earlier report does not establish whether its proposed fix was released.",
    },
  ]);
  assert.deepEqual(validateGradedVerifierVerdict(input, "DHIS2-22013"), input);
});

test("C accepts different symptoms or different claimed causes with explicit conflicting evidence", () => {
  const examples = [
    {
      rationale: "Both reports identify the same failing subtotal calculation.",
      conflictingEvidence:
        "One report shows NaN totals; the other shows an error dialog. It is unresolved whether the same defect produces both outcomes.",
    },
    {
      rationale:
        "Both reports show NaN for the same saved pivot table and metrics.",
      conflictingEvidence:
        "One report attributes the failure to parsing; the other attributes it to aggregation. Neither cause is verified, and the second report lacks a trace.",
    },
  ];
  for (const example of examples) {
    const input = verdict([{ ...duplicate, ...example, grade: "C" }]);
    assert.deepEqual(
      validateGradedVerifierVerdict(input, "DHIS2-22013"),
      input
    );
    assert.deepEqual(convexToZod(verifierVerdict).parse(input), input);
  }
});

test("C requires an explicit conflict and remains restricted to other Jira tickets", () => {
  for (const conflictingEvidence of [undefined, "", "   "]) {
    assert.equal(
      gradedRelatedItemSchema.safeParse({
        ...duplicate,
        grade: "C",
        conflictingEvidence,
      }).success,
      false
    );
  }
  const candidate = {
    ...duplicate,
    grade: "C",
    conflictingEvidence: "The reports claim different unverified causes.",
  };
  assert.equal(
    gradedRelatedItemSchema.safeParse({
      ...candidate,
      source: "community",
      url: community.url,
    }).success,
    false
  );
  assert.equal(
    gradedRelatedItemSchema.safeParse({
      ...candidate,
      url: community.url,
    }).success,
    false
  );
  assert.throws(
    () =>
      validateGradedVerifierVerdict(
        verdict([
          {
            ...candidate,
            url: "https://dhis2.atlassian.net/browse/DHIS2-22013",
          },
        ]),
        "DHIS2-22013"
      ),
    /current Jira ticket/
  );
});

test("documented CoP experience and specifically applicable guidance are accepted in Related", () => {
  const analogue = {
    ...community,
    grade: "B",
    relation: "related",
    rationale:
      "This CoP report also shows NaN reporting-rate totals. It demonstrates that excluding empty organisation units avoids the failure, a condition not described in the current ticket.",
  };
  const context = {
    ...community,
    grade: "C",
    source: "other",
    rationale:
      "The documentation defines the expected reporting-rate total. Compare that formula with the observed NaN.",
    url: "https://docs.dhis2.org/en/use/user-guides/dhis-core-version-243.html",
  };
  assert.ok(gradedRelatedItemSchema.safeParse(analogue).success);
  assert.ok(gradedRelatedItemSchema.safeParse(context).success);
  assert.equal(
    gradedRelatedItemSchema.safeParse({ ...duplicate, grade: "C" }).success,
    false
  );
  assert.equal(
    gradedRelatedItemSchema.safeParse({ ...context, grade: "D" }).success,
    false
  );
});

test("the current ticket belongs only in Sources", () => {
  for (const relation of ["potential_duplicate", "related"]) {
    assert.throws(
      () =>
        validateGradedVerifierVerdict(
          verdict([
            {
              ...duplicate,
              relation,
              url: "https://dhis2.atlassian.net/browse/DHIS2-22013#comment-1",
            },
          ]),
          "DHIS2-22013"
        ),
      /current Jira ticket/
    );
  }
});

test("a Jira reference cannot occupy both widgets, even with different fragments", () => {
  assert.throws(
    () =>
      validateGradedVerifierVerdict(
        verdict([
          duplicate,
          {
            ...duplicate,
            relation: "related",
            url: `${duplicate.url}?focusedCommentId=1#comment-1`,
          },
        ]),
        "DHIS2-22013"
      ),
    /only once/
  );
});

test("Sources can include a reference also in Related", () => {
  const input = verdict([duplicate, community]);
  assert.deepEqual(validateGradedVerifierVerdict(input, "DHIS2-22013"), input);
});

test("all Jira widget entries require canonical URLs", () => {
  for (const relation of ["potential_duplicate", "related"]) {
    for (const url of [
      `${duplicate.url}/`,
      duplicate.url.replace("https:", "http:"),
      duplicate.url.toLowerCase(),
      community.url,
    ]) {
      assert.equal(
        gradedRelatedItemSchema.safeParse({ ...duplicate, relation, url })
          .success,
        false,
        `${relation}: ${url}`
      );
    }
  }
});

test("Jira URL variants cannot bypass identity checks under another source type", () => {
  for (const url of [
    `${duplicate.url}/`,
    duplicate.url.replace("https:", "http:"),
    "https://DHIS2.atlassian.net:443/browse/dhis2-4681/?focusedCommentId=1#comment-1",
  ]) {
    const item = { ...community, source: "other", url };
    assert.throws(
      () => validateGradedVerifierVerdict(verdict([item]), "DHIS2-4681"),
      /current Jira ticket/,
      url
    );
    assert.throws(
      () =>
        validateGradedVerifierVerdict(
          verdict([duplicate, item]),
          "DHIS2-22013"
        ),
      /only once/,
      url
    );
  }
});

test("every widget reference must also appear in Sources", () => {
  for (const item of [duplicate, community]) {
    const input = verdict([item]);
    input.sources = [];
    assert.throws(
      () => validateGradedVerifierVerdict(input, "DHIS2-22013"),
      /Include the reference in Sources/
    );
    input.sources = verdict([]).sources.filter(
      (source) => source.url !== item.url
    );
    assert.throws(
      () => validateGradedVerifierVerdict(input, "DHIS2-22013"),
      /Include the reference in Sources/
    );
  }
});

test("Sources completeness compares normalized identities without rewriting URLs", () => {
  for (const url of [
    `${duplicate.url}/`,
    duplicate.url.replace("https:", "http:"),
    "https://DHIS2.atlassian.net:443/browse/dhis2-4681/?focusedCommentId=1#comment-1",
  ]) {
    const input = {
      ...verdict([
        duplicate,
        { ...community, url: `${community.url}#reply-2` },
      ]),
      sources: [
        { title: duplicate.title, url },
        { title: community.title, url: `${community.url}#reply-1` },
        {
          title: "Current report",
          url: "https://dhis2.atlassian.net/browse/DHIS2-22013",
        },
      ],
    };
    assert.deepEqual(
      validateGradedVerifierVerdict(input, "DHIS2-22013"),
      input
    );
  }
});

test("different hosts, issues, and non-Jira query parameters do not satisfy Sources", () => {
  for (const url of [
    duplicate.url.replace(
      "dhis2.atlassian.net",
      "dhis2.atlassian.net.evil.example"
    ),
    duplicate.url.replace(
      "dhis2.atlassian.net",
      "dhis2.atlassian.net@community.dhis2.org"
    ),
    duplicate.url.replace("4681", "4682"),
  ]) {
    assert.throws(
      () =>
        validateGradedVerifierVerdict(
          {
            ...verdict([duplicate]),
            sources: [{ title: duplicate.title, url }],
          },
          "DHIS2-22013"
        ),
      /Include the reference in Sources/
    );
  }
  assert.throws(
    () =>
      validateGradedVerifierVerdict(
        verdict([{ ...community, url: `${community.url}?page=2` }]),
        "DHIS2-22013"
      ),
    /Include the reference in Sources/
  );
});

test("storage accepts historical verdicts without changing their confidence or placement", () => {
  const legacy = {
    gate: "passed",
    rationale: "Legacy assessment.",
    relatedItems: [
      {
        confidence: "medium",
        rationale: "Original report.",
        relation: "potential_duplicate",
        source: "community",
        title: community.title,
        url: community.url,
      },
    ],
    sources: [],
    summary: "Ready to test.",
  };
  const storageSchema = convexToZod(verifierVerdict);
  assert.deepEqual(storageSchema.parse(legacy), legacy);
  assert.equal(gradedVerifierVerdictSchema.safeParse(legacy).success, false);
  assert.deepEqual(
    storageSchema.parse(verdict([duplicate, community])),
    verdict([duplicate, community])
  );
  assert.deepEqual(storageSchema.parse(verdict([])), verdict([]));
  // Convex rejects extra fields, while convexToZod strips them by default.
  const strictStorageSchema = z.union(
    storageSchema.options.map((option) => option.strict())
  );
  assert.equal(
    strictStorageSchema.safeParse({ ...legacy, rubricVersion: 1 }).success,
    false
  );
});

test("the agent schema exports the required B and C evidence in JSON Schema", () => {
  const schema = z.toJSONSchema(gradedVerifierVerdictSchema, {
    target: "draft-7",
  });
  const json = JSON.stringify(schema);
  assert.match(json, /missingEvidence/);
  assert.match(json, /conflictingEvidence/);
  assert.doesNotMatch(json, /"confidence"/);
});
