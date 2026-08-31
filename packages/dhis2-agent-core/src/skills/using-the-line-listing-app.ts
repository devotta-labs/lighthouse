import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `

## Good to know
- Line Listing reads analytics tables, not live tracker tables. Newly created or
  changed events remain invisible until analytics is regenerated.
- The default relative-period behavior can exclude the current incomplete
  month. Events created today may still appear missing after analytics succeeds;
  use an explicit period such as “This year” or date test events inside the
  selected period.`;

export const usingTheLineListingAppSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Load this before testing, reproducing, or working with tracker or analytics data in the DHIS2 Line Listing app.",
  name: "using-the-line-listing-app",
};
