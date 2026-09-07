export const VERIFIER_RUBRIC_VERSION = 1;

export const DUPLICATE_CATEGORIES = {
  A: {
    label: "Matching report",
    criteria:
      "Reports describe the same problem, with enough supporting evidence and no material conflict. Probably a duplicate.",
  },
  B: {
    label: "Incomplete evidence",
    criteria:
      "Reports may describe the same problem, but missing information prevents a conclusion.",
  },
  C: {
    label: "Conflicting evidence",
    criteria:
      "Evidence suggests the same problem, but meaningful differences or conflicting claims remain unresolved.",
  },
} as const;

export const RELATED_CATEGORIES = {
  A: {
    label: "Direct connection",
    criteria:
      "The source explicitly connects to this ticket or documents the same reported incident, such as the originating community post or a PR addressing the ticket.",
  },
  B: {
    label: "Concrete analogue",
    criteria:
      "A specific shared behavior or mechanism, with a stated difference and a clear investigative use. Similar wording alone is insufficient.",
  },
  C: {
    label: "Useful context",
    criteria:
      "Establishes an exact expected behavior, prerequisite, or diagnostic step relevant to this report. State its practical use; general documentation is insufficient.",
  },
} as const;

export const JIRA_ISSUE_URL_PATTERN =
  /^https:\/\/dhis2\.atlassian\.net\/browse\/([A-Z][A-Z0-9]*-\d+)(?:[?#].*)?$/;

export function jiraIssueKey(url: string): string | undefined {
  return JIRA_ISSUE_URL_PATTERN.exec(url)?.[1];
}
