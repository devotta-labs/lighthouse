import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `The DHIS2 Community of Practice is Discourse and supports anonymous JSON reads.

- Search with GET https://community.dhis2.org/search.json?q=<encoded query>&page=1.
- Use several short two- or three-concept queries plus spelling and hyphenation variants.
- Exact phrases and in:title are precision passes; tags are optional because tagging is incomplete.
- Hydrate only promising topics with GET https://community.dhis2.org/t/<topic-id>.json.
- Inspect resolutions, matched replies, and outbound Jira links.
- Treat results as candidates, never an authoritative duplicate decision.`;

export const usingTheCommunityOfPracticeApiSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Use anonymous Community of Practice JSON APIs for bounded duplicate-candidate research.",
  name: "using-the-community-of-practice-api",
};
