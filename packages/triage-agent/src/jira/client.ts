import {
  planAttachmentFiles,
  type TriageAttachment,
} from "../sandbox/attachments.ts";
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
  };
  key: string;
}

export async function fetchIssue(jiraKey: string): Promise<JiraIssue> {
  const url = new URL(`${JIRA_BASE_URL}/rest/api/3/issue/${jiraKey}`);
  url.searchParams.set(
    "fields",
    "summary,description,issuetype,versions,attachment"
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

export function issueAttachments(issue: JiraIssue): TriageAttachment[] {
  return (issue.fields.attachment ?? []).map((attachment) => ({
    filename: attachment.filename,
    mimeType: attachment.mimeType,
    size: attachment.size,
    url: attachment.content,
  }));
}

export function buildTriagePrompt(issue: JiraIssue): string {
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
    comments: [],
    description: issueDescription(issue),
    summary: issue.fields.summary,
  };
}
