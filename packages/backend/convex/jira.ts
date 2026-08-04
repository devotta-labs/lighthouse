import { v } from "convex/values";

import { action } from "./_generated/server";
import { requireAuthenticatedUser } from "./authHelpers";

const JIRA_BASE_URL = "https://dhis2.atlassian.net";
const JIRA_PROJECT = "DHIS2";
const PAGE_SIZE = 50;
const JIRA_HEADERS = {
  Accept: "application/json",
  "Accept-Language": "en",
  "X-Force-Accept-Language": "true",
};

interface JiraSearchResponse {
  isLast: boolean;
  issues: Array<{
    key: string;
    fields: {
      summary: string;
      created: string;
      status?: { name?: string };
      issuetype?: { name?: string };
      versions?: Array<{ name?: string }>;
    };
  }>;
  nextPageToken?: string;
}

type JiraProjectStatuses = Array<{
  name: string;
  statuses: Array<{ name: string }>;
}>;

type JiraComponents = Array<{ name: string }>;

const clean = (value: string) => value.replaceAll('"', "").trim();
const quoteList = (values: string[]) =>
  values.map((value) => `"${clean(value)}"`).join(", ");

export const filterOptions = action({
  args: {},
  handler: async (ctx) => {
    await requireAuthenticatedUser(ctx);

    const [statusesResponse, componentsResponse] = await Promise.all([
      fetch(`${JIRA_BASE_URL}/rest/api/3/project/${JIRA_PROJECT}/statuses`, {
        headers: JIRA_HEADERS,
      }),
      fetch(`${JIRA_BASE_URL}/rest/api/3/project/${JIRA_PROJECT}/components`, {
        headers: JIRA_HEADERS,
      }),
    ]);
    if (!(statusesResponse.ok && componentsResponse.ok)) {
      throw new Error(
        `Jira metadata fetch failed with status ${statusesResponse.status}/${componentsResponse.status}`
      );
    }
    const statusesByType =
      (await statusesResponse.json()) as JiraProjectStatuses;
    const components = (await componentsResponse.json()) as JiraComponents;

    return {
      components: components.map((component) => component.name).sort(),
      issueTypes: statusesByType.map((type) => type.name).sort(),
      statuses: [
        ...new Set(
          statusesByType.flatMap((type) =>
            type.statuses.map((status) => status.name)
          )
        ),
      ].sort(),
    };
  },
});

interface JiraIssueResponse {
  fields: {
    summary: string;
    created: string;
    status?: { name?: string };
    issuetype?: { name?: string };
    reporter?: { displayName?: string };
    versions?: Array<{ name?: string }>;
    attachment?: Array<{
      filename: string;
      mimeType: string;
      size: number;
      content: string;
    }>;
    comment?: {
      comments: Array<{
        author?: { displayName?: string };
        created: string;
      }>;
    };
  };
  key: string;
  renderedFields?: {
    description?: string;
    comment?: { comments: Array<{ body?: string }> };
  };
}

interface JiraIssueMetadataResponse {
  fields: Pick<
    JiraIssueResponse["fields"],
    "created" | "status" | "issuetype" | "reporter" | "versions"
  >;
}

export const issueMetadata = action({
  args: { jiraKey: v.string() },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const url = new URL(
      `${JIRA_BASE_URL}/rest/api/3/issue/${encodeURIComponent(clean(args.jiraKey))}`
    );
    url.searchParams.set(
      "fields",
      "status,issuetype,versions,created,reporter"
    );

    const response = await fetch(url, { headers: JIRA_HEADERS });
    if (!response.ok) {
      throw new Error(`Jira issue fetch failed with status ${response.status}`);
    }
    const data = (await response.json()) as JiraIssueMetadataResponse;

    return {
      affectedVersions: (data.fields.versions ?? [])
        .map((version) => version.name)
        .filter((name): name is string => Boolean(name)),
      createdAt: data.fields.created,
      issueType: data.fields.issuetype?.name,
      reporter: data.fields.reporter?.displayName,
      status: data.fields.status?.name,
    };
  },
});

export const issueDetails = action({
  args: { jiraKey: v.string() },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const url = new URL(
      `${JIRA_BASE_URL}/rest/api/3/issue/${encodeURIComponent(clean(args.jiraKey))}`
    );
    url.searchParams.set(
      "fields",
      "summary,description,comment,attachment,status,issuetype,versions,created,reporter"
    );
    url.searchParams.set("expand", "renderedFields");

    const response = await fetch(url, { headers: JIRA_HEADERS });
    if (!response.ok) {
      throw new Error(`Jira issue fetch failed with status ${response.status}`);
    }
    const data = (await response.json()) as JiraIssueResponse;
    const renderedComments = data.renderedFields?.comment?.comments ?? [];

    return {
      affectedVersions: (data.fields.versions ?? [])
        .map((version) => version.name)
        .filter((name): name is string => Boolean(name)),
      attachments: (data.fields.attachment ?? []).map((attachment) => ({
        fileName: attachment.filename,
        mimeType: attachment.mimeType,
        size: attachment.size,
        url: attachment.content,
      })),
      comments: (data.fields.comment?.comments ?? []).map((comment, index) => ({
        author: comment.author?.displayName ?? "Unknown",
        bodyHtml: renderedComments[index]?.body ?? "",
        createdAt: comment.created,
      })),
      createdAt: data.fields.created,
      descriptionHtml: data.renderedFields?.description ?? "",
      issueType: data.fields.issuetype?.name,
      jiraKey: data.key,
      jiraUrl: `${JIRA_BASE_URL}/browse/${data.key}`,
      reporter: data.fields.reporter?.displayName,
      status: data.fields.status?.name,
      summary: data.fields.summary,
    };
  },
});

export const searchIssues = action({
  args: {
    components: v.optional(v.array(v.string())),
    issueTypes: v.optional(v.array(v.string())),
    nextPageToken: v.optional(v.string()),
    searchText: v.optional(v.string()),
    statuses: v.optional(v.array(v.string())),
  },
  handler: async (ctx, args) => {
    await requireAuthenticatedUser(ctx);

    const search = args.searchText?.trim();
    const keyMatch = search?.match(/^(?:([a-z][a-z0-9]*)-)?(\d+)$/i);
    const filterClauses = [
      ...(args.issueTypes?.length
        ? [`issuetype IN (${quoteList(args.issueTypes)})`]
        : []),
      ...(args.statuses?.length
        ? [`status IN (${quoteList(args.statuses)})`]
        : []),
      ...(args.components?.length
        ? [`component IN (${quoteList(args.components)})`]
        : []),
    ];
    const textClause = search ? `text ~ "${clean(search)}"` : undefined;
    const jql = keyMatch
      ? `project = ${JIRA_PROJECT} AND ((${[textClause, ...filterClauses].filter(Boolean).join(" AND ")}) OR issuekey = ${(keyMatch[1] ?? JIRA_PROJECT).toUpperCase()}-${keyMatch[2]})`
      : [
          `project = ${JIRA_PROJECT}`,
          ...filterClauses,
          ...(textClause ? [textClause] : []),
        ].join(" AND ");

    const url = new URL(`${JIRA_BASE_URL}/rest/api/3/search/jql`);
    url.searchParams.set("jql", `${jql} ORDER BY created DESC`);
    url.searchParams.set("maxResults", String(PAGE_SIZE));
    url.searchParams.set("fields", "summary,status,issuetype,versions,created");
    if (args.nextPageToken) {
      url.searchParams.set("nextPageToken", args.nextPageToken);
    }

    const response = await fetch(url, { headers: JIRA_HEADERS });
    if (!response.ok) {
      throw new Error(`Jira search failed with status ${response.status}`);
    }
    const data = (await response.json()) as JiraSearchResponse;

    return {
      issues: data.issues.map((issue) => ({
        affectedVersions: (issue.fields.versions ?? [])
          .map((version) => version.name)
          .filter((name): name is string => Boolean(name)),
        createdAt: issue.fields.created,
        issueType: issue.fields.issuetype?.name,
        jiraKey: issue.key,
        jiraUrl: `${JIRA_BASE_URL}/browse/${issue.key}`,
        status: issue.fields.status?.name,
        summary: issue.fields.summary,
      })),
      nextPageToken: data.isLast ? undefined : data.nextPageToken,
    };
  },
});
