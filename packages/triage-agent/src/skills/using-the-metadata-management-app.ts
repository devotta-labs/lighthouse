import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `

## Good to know
- Metadata Management is the newer app taking over from the legacy Maintenance
  app. Tickets can refer to either application. Unless a ticket depends on
  behavior specific to legacy Maintenance, use Metadata Management.`;

export const usingTheMetadataManagementAppSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Load this before testing, reproducing, or clicking through anything in the DHIS2 Metadata Management or legacy Maintenance app.",
  name: "using-the-metadata-management-app",
};
