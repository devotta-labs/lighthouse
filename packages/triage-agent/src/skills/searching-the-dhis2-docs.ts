import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `Official DHIS2 documentation is a static MkDocs site with a downloadable Lunr index.

- Download https://docs.dhis2.org/en/search/search_index.json with curl.
- Cache it for the current run and use its ETag when practical; do not repeatedly download it.
- Search the index locally with a small Node script using short lexical queries and title/text fields.
- Inspect only the most promising official pages and cite their canonical URLs.
- Use docs to understand terminology and documented behavior, not to infer that a reported symptom reproduces.`;

export const searchingTheDhis2DocsSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Download and search the official DHIS2 documentation index with bounded local lexical queries.",
  name: "searching-the-dhis2-docs",
};
