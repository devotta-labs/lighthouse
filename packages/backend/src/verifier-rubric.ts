export const VERIFIER_RUBRIC_VERSION = 1;

export const DUPLICATE_GRADES = {
  A: {
    label: "Matching report",
    criteria:
      "Same affected feature or operation, same observable failure, and matching reproduction conditions. No unresolved material contradiction.",
  },
  B: {
    label: "Incomplete match",
    criteria:
      "Same affected feature or operation and same specific failure, but a decisive reproduction condition is missing. No known contradiction. State the missing evidence explicitly.",
  },
} as const;

export const RELATED_GRADES = {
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
