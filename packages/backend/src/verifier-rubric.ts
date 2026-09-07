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
    label: "Direct context",
    criteria:
      "Adds concrete information explicitly linked to this ticket or incident.",
  },
  B: {
    label: "Similar report",
    criteria:
      "Closely matching behavior with a new documented finding, condition, or workaround.",
  },
  C: {
    label: "Guidance",
    criteria:
      "Directly explains this behavior or gives a specifically applicable diagnostic step.",
  },
} as const;

export const JIRA_ISSUE_URL_PATTERN =
  /^https:\/\/dhis2\.atlassian\.net\/browse\/([A-Z][A-Z0-9]*-\d+)(?:[?#].*)?$/;

const JIRA_ISSUE_PATH_PATTERN = /^\/browse\/([A-Z][A-Z0-9]*-\d+)\/?$/i;

export function jiraIssueKey(url: string): string | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return;
  }
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.hostname !== "dhis2.atlassian.net" ||
    parsed.port ||
    parsed.username ||
    parsed.password
  ) {
    return;
  }
  return JIRA_ISSUE_PATH_PATTERN.exec(parsed.pathname)?.[1]?.toUpperCase();
}
