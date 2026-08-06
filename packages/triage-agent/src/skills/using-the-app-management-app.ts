import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `

## Good to know
- On DHIS2 2.41, \`/api/apps\` omits bundled legacy apps. App Management still
  displays them, usually without versions. Do not interpret their absence from
  \`/api/apps\` as “not installed.”`;

export const usingTheAppManagementAppSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Load this before testing, reproducing, or clicking through anything in the DHIS2 App Management app.",
  name: "using-the-app-management-app",
};
