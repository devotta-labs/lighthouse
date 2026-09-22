import type { JiraIssue } from "@workspace/backend/jira";
import { jiraAgentIssueSchema } from "@workspace/backend/jira";
import type { Dhis2Attachment } from "@workspace/dhis2-agent-core";
import { planAttachmentFiles } from "@workspace/dhis2-agent-core";

import { adfToText } from "./adf.ts";

export type { JiraIssue } from "@workspace/backend/jira";

export const JIRA_BASE_URL = "https://dhis2.atlassian.net";

const JIRA_HEADERS = {
  Accept: "application/json",
  "Accept-Language": "en",
  "X-Force-Accept-Language": "true",
};

export const fetchIssue = async (jiraKey: string): Promise<JiraIssue> => {
  const url = new URL(`${JIRA_BASE_URL}/rest/api/3/issue/${jiraKey}`);
  url.searchParams.set(
    "fields",
    "summary,description,issuetype,versions,attachment,comment"
  );
  const response = await fetch(url, { headers: JIRA_HEADERS });

  if (!response.ok) {
    throw new Error(`Jira fetch for ${jiraKey} failed: ${response.status}`);
  }

  return jiraAgentIssueSchema.parse(await response.json());
};

export const issueDescription = (issue: JiraIssue): string =>
  adfToText(issue.fields.description);

export const issueAttachments = (issue: JiraIssue): Dhis2Attachment[] =>
  (issue.fields.attachment ?? []).map((attachment) => ({
    filename: attachment.filename,
    mimeType: attachment.mimeType,
    size: attachment.size,
    url: attachment.content,
  }));

export const buildTriagePrompt = (
  issue: JiraIssue,
  rerunNote?: string
): string => {
  const description = issueDescription(issue);

  const attachments = planAttachmentFiles(issueAttachments(issue)).map(
    (attachment) =>
      `- ./${attachment.path} (${attachment.mimeType}, ${attachment.size} bytes)`
  );

  const affectedVersions = (issue.fields.versions ?? [])
    .flatMap((version) => (version.name ? [version.name] : []))
    .join(", ");

  return [
    "Triage this DHIS2 bug ticket.",
    "",
    `Ticket: ${issue.key}`,
    `Summary: ${issue.fields.summary}`,
    rerunNote ? `Rerun note from the triager: ${rerunNote}` : undefined,
    affectedVersions
      ? `Affected versions as reported (unverified): ${affectedVersions}`
      : undefined,
    "",
    "Description:",
    description || "(no description)",
    attachments.length ? "" : undefined,
    attachments.length
      ? "Attachments (already downloaded into ./attachments/ in your working directory):"
      : undefined,
    ...attachments,
    "",
    "Work through the full version matrix, then submit your result with the report_result tool.",
  ]
    .filter((line) => line !== undefined)
    .join("\n");
};

export const ticketSnapshot = (issue: JiraIssue) => ({
  affectedVersions: (issue.fields.versions ?? [])
    .map((version) => version.name)
    .filter((name): name is string => Boolean(name)),
  comments: (issue.fields.comment?.comments ?? []).map((comment) => ({
    author: comment.author?.displayName ?? "Unknown",
    body: adfToText(comment.body),
  })),
  description: issueDescription(issue),
  summary: issue.fields.summary,
});

export const buildVerifierPrompt = (
  issue: JiraIssue,
  rerunNote?: string
): string => {
  const snapshot = ticketSnapshot(issue);

  return [
    "Verify whether this DHIS2 bug ticket is ready for triage.",
    "",
    `Ticket: ${issue.key}`,
    `Summary: ${snapshot.summary}`,
    snapshot.affectedVersions.length > 0
      ? `Affected versions as reported (unverified): ${snapshot.affectedVersions.join(", ")}`
      : undefined,
    rerunNote ? `Rerun note from the triager: ${rerunNote}` : undefined,
    "",
    "Description:",
    snapshot.description || "(no description)",
    snapshot.comments.length > 0 ? "" : undefined,
    snapshot.comments.length > 0 ? "Comments:" : undefined,
    ...snapshot.comments.map(
      (comment) => `- ${comment.author}: ${comment.body}`
    ),
    "",
    "Complete bounded source research, then submit the verdict with report_verdict.",
  ]
    .filter((line) => line !== undefined)
    .join("\n");
};

export const ticketFields = (issue: JiraIssue) => ({
  issueType: issue.fields.issuetype?.name,
  jiraKey: issue.key,
  jiraUrl: `${JIRA_BASE_URL}/browse/${issue.key}`,
  summary: issue.fields.summary,
});
