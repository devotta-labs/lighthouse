# Verifier reference grading

New verifier verdicts carry `rubricVersion: 1`. Grades classify the evidence for a
relationship. They do not confirm a duplicate, establish causation, rate source
quality, or verify that a fix works. Select a grade only after identifying the
facts; every criterion must be met.

## Widget responsibilities

- **Potential duplicates:** other Jira tickets that may cover the same bug. The
  verifier must read their contents and use canonical DHIS2 Jira issue URLs.
- **Related:** community discussions, related Jira tickets, fixes, PRs, commits,
  branches, workarounds, and documentation with a specific practical use.
- **Sources:** every reference that materially informed the assessment, including
  references shown in either widget. Ungraded; not a history of visited pages.

Each reference appears in at most one of the first two widgets. The current Jira
ticket belongs only in Sources. Empty widgets are omitted. Reference research
and grading do not change the deliberately permissive reproduction gate.

## Potential duplicates

| Grade | Criteria | Placement |
| --- | --- | --- |
| A · Matching report | Same feature or operation, observable failure, and reproduction conditions; no unresolved material contradiction. | Potential duplicates |
| B · Incomplete match | Same feature or operation and specific failure; a decisive reproduction condition is missing, with no known contradiction. Name the missing condition and which report lacks it in `missingEvidence`. | Potential duplicates |
| C · Different problem | A known material difference prevents treating it as the same report. | Assess independently under Related |
| D · Insufficient evidence | Titles, keywords, broad symptoms, or unread search results only. | Omit |

Only A and B are submitted as duplicate grades. Missing information can justify B;
conflicting information cannot. Different versions alone do not rule out the same
bug. Explain a documented fix or later recurrence before calling it a match.

## Related

| Grade | Criteria |
| --- | --- |
| A · Direct connection | Explicitly connects to the current ticket or documents the same reported incident. |
| B · Concrete analogue | A specific shared behavior or mechanism, a stated difference, and a clear investigative use. |
| C · Useful context | An exact expected behavior, prerequisite, or diagnostic step, with its practical use stated. |
| D · General overlap | Same product or topic without a specific contribution. Omit. |

Only A–C are submitted. Generic documentation belongs only in Sources if it
actually informed the assessment. Rationale text states the matching evidence,
material differences or uncertainty, and practical use. UI badges show only the
letter; hover or keyboard focus reveals the category and criteria.

## Review examples

These are illustrative classification cases, not fresh assessments of live tickets.

| Evidence | Expected assessment |
| --- | --- |
| Originating CoP post explicitly links to the current Jira ticket. | Related A, never a duplicate. Read any other linked Jira independently. |
| Another Jira report has the same metrics, NaN subtotals, and pivot layout. | Duplicate A if no material contradiction remains. |
| Another Jira report has the same specific failure but omits subtotal settings. | Duplicate B; identify that missing setting explicitly. |
| Similar calculation failure affects a different metric, with a workaround useful for comparison. | Related B; state the difference and proposed comparison. |
| Documentation specifies the exact formula for the affected reporting-rate total. | Related C if it provides a concrete expected value or diagnostic comparison. |
| Documentation mentions pivot tables without explaining the affected behavior. | No Related entry; Sources only if it materially informed the verdict. |
| A search result mentions reporting rates but the ticket was not read. | No duplicate entry. |

## Compatibility and rollout

The storage validator accepts both the historical confidence format and the
versioned grade format. New verifier tools emit only the grade format. Existing
verdicts are neither rewritten nor regraded: their confidence labels, filtering,
widget names, and reference placement stay unchanged. Legacy in-flight agents
can still finish. No data migration or backfill is needed.

Deploy the widened Convex schema and validation before deploying the updated
verifier writer. Then deploy the app and agent together. The prompt and tooltip
definitions share `packages/backend/src/verifier-rubric.ts`; validation also checks
canonical Jira duplicate URLs, required B evidence, and duplicate/self references.
