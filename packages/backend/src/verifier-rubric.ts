export const VERIFIER_RUBRIC_VERSION = 1;

export const DUPLICATE_CATEGORIES = {
  A: {
    criteria:
      "Reports describe the same problem, with enough supporting evidence and no material conflict. Probably a duplicate.",
    label: "Matching report",
  },
  B: {
    criteria:
      "Reports may describe the same problem, but missing information prevents a conclusion.",
    label: "Incomplete evidence",
  },
  C: {
    criteria:
      "Evidence suggests the same problem, but meaningful differences or conflicting claims remain unresolved.",
    label: "Conflicting evidence",
  },
} as const;

export const RELATED_CATEGORIES = {
  A: {
    criteria:
      "Adds concrete information explicitly linked to this ticket or incident.",
    label: "Direct context",
  },
  B: {
    criteria:
      "Closely matching behavior with a new documented finding, condition, or workaround.",
    label: "Similar report",
  },
  C: {
    criteria:
      "Directly explains this behavior or gives a specifically applicable diagnostic step.",
    label: "Guidance",
  },
} as const;

export const JIRA_ISSUE_URL_PATTERN =
  /^https:\/\/dhis2\.atlassian\.net\/browse\/(?<issueKey>[A-Z][A-Z0-9]*-\d+)(?:[?#].*)?$/u;

const JIRA_ISSUE_PATH_PATTERN =
  /^\/browse\/(?<issueKey>[A-Z][A-Z0-9]*-\d+)\/?$/iu;

export const jiraIssueKey = (url: string): string | undefined => {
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
};
