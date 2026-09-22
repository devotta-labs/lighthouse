import { z } from "zod";

import {
  jiraComponentsSchema,
  jiraIssueDetailsSchema,
  jiraIssueMetadataSchema,
  jiraProjectStatusesSchema,
  jiraSearchResponseSchema,
} from "../../jira";
import { authedProcedure, router } from "../init";

const JIRA_BASE_URL = "https://dhis2.atlassian.net";

const JIRA_PROJECT = "DHIS2";

const PAGE_SIZE = 50;

const JIRA_KEY_PATTERN = /^(?:(?<project>[a-z][a-z0-9]*)-)?(?<number>\d+)$/iu;

const JIRA_HEADERS = {
  Accept: "application/json",
  "Accept-Language": "en",
  "X-Force-Accept-Language": "true",
};

const clean = (value: string) => value.replaceAll('"', "").trim();

const quoteList = (values: string[]) =>
  values.map((value) => `"${clean(value)}"`).join(", ");

const versionNames = (
  versions: { name?: string | null }[] | null | undefined
) =>
  (versions ?? [])
    .map((version) => version.name)
    .filter((name): name is string => Boolean(name));

const issueUrl = (jiraKey: string, fields: string) => {
  const url = new URL(
    `${JIRA_BASE_URL}/rest/api/3/issue/${encodeURIComponent(clean(jiraKey))}`
  );

  url.searchParams.set("fields", fields);

  return url;
};

const jiraKeyInput = z.object({ jiraKey: z.string() });

export const jiraRouter = router({
  filterOptions: authedProcedure.query(async () => {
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

    const statusesByType = jiraProjectStatusesSchema.parse(
      await statusesResponse.json()
    );

    const components = jiraComponentsSchema.parse(
      await componentsResponse.json()
    );

    return {
      components: components.map((component) => component.name).toSorted(),
      issueTypes: statusesByType.map((type) => type.name).toSorted(),
      statuses: [
        ...new Set(
          statusesByType.flatMap((type) =>
            type.statuses.map((status) => status.name)
          )
        ),
      ].toSorted(),
    };
  }),

  issueDetails: authedProcedure.input(jiraKeyInput).query(async ({ input }) => {
    const url = issueUrl(
      input.jiraKey,
      "summary,description,comment,attachment,status,issuetype,versions,created,reporter"
    );

    url.searchParams.set("expand", "renderedFields");

    const response = await fetch(url, { headers: JIRA_HEADERS });

    if (!response.ok) {
      throw new Error(`Jira issue fetch failed with status ${response.status}`);
    }

    const data = jiraIssueDetailsSchema.parse(await response.json());
    const renderedComments = data.renderedFields?.comment?.comments ?? [];

    return {
      affectedVersions: versionNames(data.fields.versions),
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
  }),

  issueMetadata: authedProcedure
    .input(jiraKeyInput)
    .query(async ({ input }) => {
      const url = issueUrl(
        input.jiraKey,
        "status,issuetype,versions,created,reporter"
      );

      const response = await fetch(url, { headers: JIRA_HEADERS });

      if (!response.ok) {
        throw new Error(
          `Jira issue fetch failed with status ${response.status}`
        );
      }

      const data = jiraIssueMetadataSchema.parse(await response.json());

      return {
        affectedVersions: versionNames(data.fields.versions),
        createdAt: data.fields.created,
        issueType: data.fields.issuetype?.name,
        reporter: data.fields.reporter?.displayName,
        status: data.fields.status?.name,
      };
    }),

  searchIssues: authedProcedure
    .input(
      z.object({
        components: z.array(z.string()).optional(),
        issueTypes: z.array(z.string()).optional(),
        nextPageToken: z.string().optional(),
        searchText: z.string().optional(),
        statuses: z.array(z.string()).optional(),
      })
    )
    .query(async ({ input }) => {
      const search = input.searchText?.trim();

      const keyMatch = search?.match(JIRA_KEY_PATTERN);

      const filterClauses = [
        ...(input.issueTypes?.length
          ? [`issuetype IN (${quoteList(input.issueTypes)})`]
          : []),
        ...(input.statuses?.length
          ? [`status IN (${quoteList(input.statuses)})`]
          : []),
        ...(input.components?.length
          ? [`component IN (${quoteList(input.components)})`]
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
      url.searchParams.set(
        "fields",
        "summary,status,issuetype,versions,created"
      );

      if (input.nextPageToken) {
        url.searchParams.set("nextPageToken", input.nextPageToken);
      }

      const response = await fetch(url, { headers: JIRA_HEADERS });

      if (!response.ok) {
        throw new Error(`Jira search failed with status ${response.status}`);
      }

      const data = jiraSearchResponseSchema.parse(await response.json());

      return {
        issues: data.issues.map((issue) => ({
          affectedVersions: versionNames(issue.fields.versions),
          createdAt: issue.fields.created,
          issueType: issue.fields.issuetype?.name,
          jiraKey: issue.key,
          jiraUrl: `${JIRA_BASE_URL}/browse/${issue.key}`,
          status: issue.fields.status?.name,
          summary: issue.fields.summary,
        })),
        nextPageToken: data.isLast ? undefined : data.nextPageToken,
      };
    }),
});
