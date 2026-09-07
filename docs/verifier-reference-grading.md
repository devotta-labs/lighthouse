# Verifier reference categories

New verifier verdicts carry `rubricVersion: 1`. Letters are relationship categories,
not scores. Choose the category that best explains the evidence. Duplicate A means
probably the same problem; B and C explain what prevents an A conclusion. Categories
do not establish causation, rate source quality, or verify that a fix works. The
existing `grade` storage field carries the category letter.

## Widget responsibilities

- **Potential duplicates:** other Jira tickets that may cover the same bug. The
  verifier must read their contents and use canonical DHIS2 Jira issue URLs.
- **Related:** primarily CoP discussions and documentation that add concrete,
  source-supported information about this problem. Other references, including
  Jira tickets and fixes, must meet the same threshold.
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

Apply the inclusion threshold before categorizing a reference. It must add a concrete
fact about this problem that the current ticket lacks, supported by the contents of
the source. Its rationale explains the documented connection, specific contribution,
and important limitation. Omit it when the explanation depends on speculation.
An empty widget is preferable to plausible distractions.

| Category | Contribution |
| --- | --- |
| A · Direct context | Useful information from an originating discussion, explanation, or fix explicitly connected to this ticket or incident. |
| B · Similar report | A report with closely matching behavior that adds a documented observation, distinguishing condition, or demonstrated workaround. |
| C · Guidance | Documentation that directly explains the affected behavior or provides a specifically applicable diagnostic step. |

Categories describe contributions independently of source type. Related primarily
serves CoP posts and documentation, but an established separate Jira defect can
qualify if it contributes directly relevant evidence. A Jira report plausibly describing
the same defect belongs in Potential duplicates. A CoP post describing the same
incident remains in Related because it is not a Jira ticket.

- A requires useful information beyond the link itself. Omit empty backlinks and
  passing mentions. An explicit link establishes the relationship, not a verified
  cause or successful fix.
- B requires concrete overlap in failure, workflow, or triggering condition, evidence
  of that overlap in the source, and new documented information. It does not require
  the same technical mechanism or proof of a separate defect. Do not invent an
  interaction or diagnostic task to justify a nearby bug report.
- C requires a specifically relevant passage. General product guidance, shared
  terminology, and broad topic overlap do not qualify.

Only A–C are submitted. General background belongs only in Sources if it materially
informed the assessment. UI badges show only the letter. Hovering the category pill
for 1.5 seconds reveals its category and inclusion criteria, anchored to that pill. Each pill waits
independently; moving between pills does not bypass the delay. Keyboard focus shows
the tooltip immediately. The row separately expands the reference details.

## Review examples

These are illustrative classification cases, not fresh assessments of live tickets.

| Evidence | Expected assessment |
| --- | --- |
| Originating CoP post links to the current ticket and supplies a saved table missing from the ticket. | Related A for the added reproduction detail. Read any other linked Jira independently. |
| A CoP post only links to the current ticket, adding no information. | Omit from Related. |
| Another Jira report has the same metrics, NaN subtotals, and pivot layout. | Duplicate A if no material contradiction remains. |
| Another Jira report has the same specific failure but omits subtotal settings. | Duplicate B; identify that missing setting explicitly. |
| Different observable errors with evidence pointing to the same failing calculation. | Duplicate C; state the shared evidence and unresolved symptom difference. |
| Same observable error, same affected saved table, but different unverified root-cause claims. | Duplicate C; identify the conflicting claims and what would resolve them. |
| A plausible same-problem connection has both missing details and conflicting evidence. | Duplicate C; explain both. |
| A CoP post reports NaN reporting-rate totals and demonstrates that excluding empty organisation units avoids them. | Related B if this documented condition is missing from the current ticket. |
| A post discusses missing data that might explain NaN, without documenting matching behavior. | Omit from Related; the connection is speculative. |
| A separate Jira defect documents closely matching behavior and a demonstrated workaround relevant to this report. | Related B if it adds concrete information; source type does not exclude it. |
| Documentation explains how empty values enter the exact totals calculation affected by this report. | Related C for the specifically relevant explanation. |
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
canonical Jira URLs in both widgets, required B missing evidence, required C
conflicting evidence, and duplicate/self references. Every widget reference must
also appear in Sources. Identity checks recognize Jira URL variants (HTTP/HTTPS,
trailing slash, letter case, query and fragment) and ignore fragments on other
references, while preserving their query parameters. Validation does not rewrite
stored URLs or change historical verdicts.
