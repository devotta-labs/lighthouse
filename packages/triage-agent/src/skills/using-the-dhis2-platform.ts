import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `

## Good to know
- On DHIS2 2.42 and later, test modern apps through Global Shell. Apps depend on
  services that the shell provides, so bypassing the shell or opening an app
  directly can produce behavior that users do not experience. DHIS2 2.41 does
  not use Global Shell.
- On DHIS2 2.42 and later, the legacy
  \`/dhis-web-commons/security/login.action\` login URL has been removed and does
  not work. Log in from the instance root. The legacy URL works on 2.41.
- After you install, upgrade, or downgrade an app, or change the core version,
  clear the browser cache and service-worker state before you verify the served
  build. Otherwise, the browser can continue to run the previous build while
  \`/api/apps\` reports the new version, which can cause an incorrect result.`;

export const usingTheDhis2PlatformSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Load this before every DHIS2 triage or reproduction task. It covers platform behavior that applies across DHIS2 apps.",
  name: "using-the-dhis2-platform",
};
