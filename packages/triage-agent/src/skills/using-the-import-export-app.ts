import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `

## Good to know
- Export completion is a silent browser download. The app may show no success
  state, and the request behaves like navigation or a download rather than an
  ordinary XHR. Verify the downloaded file instead of concluding that nothing
  happened from the UI or HAR alone.`;

export const usingTheImportExportAppSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Load this before testing, reproducing, or verifying imports or exports in the DHIS2 Import/Export app.",
  name: "using-the-import-export-app",
};
