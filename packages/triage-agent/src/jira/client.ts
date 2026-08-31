import {
  type Dhis2Attachment,
  planAttachmentFiles,
} from "@workspace/dhis2-agent-core";
import { adfToText } from "./adf.ts";

export const JIRA_BASE_URL = "https://dhis2.atlassian.net";
const JIRA_HEADERS = {
  Accept: "application/json",
  "Accept-Language": "en",
  "X-Force-Accept-Language": "true",
};

export interface JiraIssue {
  fields: {
    summary: string;
    description?: unknown;
    issuetype?: { name?: string };
    versions?: Array<{ name?: string }>;
    attachment?: Array<{
      filename: string;
      mimeType: string;
      size: number;
      content: string;
    }>;
    comment?: {
      comments?: Array<{
        author?: { displayName?: string };
        body?: unknown;
      }>;
    };
  };
  key: string;
}

export async function fetchIssue(jiraKey: string): Promise<JiraIssue> {
  const url = new URL(`${JIRA_BASE_URL}/rest/api/3/issue/${jiraKey}`);
  url.searchParams.set(
    "fields",
    "summary,description,issuetype,versions,attachment,comment"
  );
  const response = await fetch(url, { headers: JIRA_HEADERS });
  if (!response.ok) {
    throw new Error(`Jira fetch for ${jiraKey} failed: ${response.status}`);
  }
  return (await response.json()) as JiraIssue;
}

export function issueDescription(issue: JiraIssue): string {
  return adfToText(issue.fields.description);
}

export function issueAttachments(issue: JiraIssue): Dhis2Attachment[] {
  return (issue.fields.attachment ?? []).map((attachment) => ({
    filename: attachment.filename,
    mimeType: attachment.mimeType,
    size: attachment.size,
    url: attachment.content,
  }));
}

export function buildTriagePrompt(
  issue: JiraIssue,
  rerunNote?: string
): string {
  const description = issueDescription(issue);
  const attachments = planAttachmentFiles(issueAttachments(issue)).map(
    (attachment) =>
      `- ./${attachment.path} (${attachment.mimeType}, ${attachment.size} bytes)`
  );
  const affectedVersions = (issue.fields.versions ?? [])
    .map((version) => version.name)
    .filter(Boolean)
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
}

export function buildVerifierPrompt(
  issue: JiraIssue,
  rerunNote?: string
): string {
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
}

export function ticketFields(issue: JiraIssue) {
  return {
    issueType: issue.fields.issuetype?.name,
    jiraKey: issue.key,
    jiraUrl: `${JIRA_BASE_URL}/browse/${issue.key}`,
    summary: issue.fields.summary,
  };
}

export function ticketSnapshot(issue: JiraIssue) {
  return {
    affectedVersions: (issue.fields.versions ?? [])
      .map((version) => version.name)
      .filter((name): name is string => Boolean(name)),
    comments: (issue.fields.comment?.comments ?? []).map((comment) => ({
      author: comment.author?.displayName ?? "Unknown",
      body: adfToText(comment.body),
    })),
    description: issueDescription(issue),
    summary: issue.fields.summary,
  };
}
