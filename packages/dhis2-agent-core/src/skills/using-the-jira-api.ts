import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `Use anonymous Jira Cloud REST reads at dhis2.atlassian.net.

- Search with GET /rest/api/3/search/jql?jql=<encoded JQL>&fields=key,summary,description,status,created.
- Build several short JQL queries with text ~ terms. Jira stems terms but does not rank by semantic similarity.
- Fetch only promising issues with GET /rest/api/3/issue/<key>.
- Prefer distinctive error text, UI labels, product surface, object, action, and symptom.
- Do not interpret a search miss as proof that no duplicate exists.`;

export const usingTheJiraApiSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Use anonymous DHIS2 Jira REST reads for bounded duplicate-candidate research.",
  name: "using-the-jira-api",
};
