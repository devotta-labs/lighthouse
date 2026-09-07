# Verifier reference categories

New verifier verdicts carry `rubricVersion: 1`. Letters are relationship categories,
not scores. Choose the category that best explains the evidence. Duplicate A means
probably the same problem; B and C explain what prevents an A conclusion. Categories
do not establish causation, rate source quality, or verify that a fix works. The
existing `grade` storage field carries the category letter.

## Widget responsibilities

- **Potential duplicates:** other Jira tickets that may cover the same bug. The
  verifier must read their contents and use canonical DHIS2 Jira issue URLs.
- **Related:** community discussions, related Jira tickets, fixes, PRs, commits,
  branches, workarounds, and documentation with a specific practical use.
- **Sources:** every reference that materially informed the assessment, including
  references shown in either widget. Ungraded; not a history of visited pages.

Each reference appears in at most one of the first two widgets. The current Jira
ticket belongs only in Sources. Empty widgets are omitted. Reference research
and categorization do not change the deliberately permissive reproduction gate.

## Potential duplicates

| Category | Meaning |
| --- | --- |
| A · Matching report | The reports describe the same problem, with enough supporting evidence and no material conflict. Probably a duplicate. |
| B · Incomplete evidence | The reports plausibly describe the same problem, but missing information prevents a conclusion. `missingEvidence` identifies what is missing and which report lacks it. |
| C · Conflicting evidence | There is a concrete basis for suspecting the same problem, but material differences or conflicting claims remain unresolved. The rationale states the connection; `conflictingEvidence` explains what prevents A and what remains unresolved. |

Potential duplicates accepts A–C, always for other Jira tickets the verifier has
read. First establish a concrete basis for suspecting the same problem, then choose
the category that explains the relationship. Assess the reports as a whole rather
than requiring identical symptoms, reproduction steps, versions, or technical details.
B's missing information can concern any decisive aspect of the report. C's conflict
can concern any material difference or claim. When both missing and conflicting
evidence exist, choose C and explain both.

Different symptoms can share one defect, and the same symptom can have different
causes. Root-cause claims remain unverified unless supported. If the evidence
establishes separate defects, put the reference in Related if useful. Broad vocabulary,
titles, or symptoms alone do not qualify a ticket as a potential duplicate.

## Related

| Category | Criteria |
| --- | --- |
| A · Direct connection | Explicitly connects to the current ticket or documents the same reported incident. |
| B · Concrete analogue | A specific shared behavior or mechanism, a stated difference, and a clear investigative use. |
| C · Useful context | An exact expected behavior, prerequisite, or diagnostic step, with its practical use stated. |


Only A–C are submitted. General overlap without practical value is omitted. Generic documentation belongs only in Sources if it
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
| Different observable errors with evidence pointing to the same failing calculation. | Duplicate C; state the shared evidence and unresolved symptom difference. |
| Same observable error, same affected saved table, but different unverified root-cause claims. | Duplicate C; identify the conflicting claims and what would resolve them. |
| A plausible same-problem connection has both missing details and conflicting evidence. | Duplicate C; explain both. |
| The same error is confirmed to arise from separate defects, with a useful workaround comparison. | Related B; explain the established difference and practical use. |
| Documentation specifies the exact formula for the affected reporting-rate total. | Related C if it provides a concrete expected value or diagnostic comparison. |
| Documentation mentions pivot tables without explaining the affected behavior. | No Related entry; Sources only if it materially informed the verdict. |
| A search result mentions reporting rates but the ticket was not read. | No duplicate entry. |

## Compatibility and rollout

The storage validator accepts both the historical confidence format and the
versioned category format. New verifier tools emit only the category format. Existing
verdicts are neither rewritten nor regraded: their confidence labels, filtering,
widget names, and reference placement stay unchanged. Legacy in-flight agents
can still finish. No data migration or backfill is needed.

Deploy the widened Convex schema and validation before deploying the updated
verifier writer. Then deploy the app and agent together. The prompt and tooltip
definitions share `packages/backend/src/verifier-rubric.ts`; validation also checks
canonical Jira duplicate URLs, required B missing evidence, required C conflicting evidence, and duplicate/self references.
