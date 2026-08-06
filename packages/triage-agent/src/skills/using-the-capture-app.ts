import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `

## Good to know
- Capture caches metadata in IndexedDB. After creating or changing metadata
  (programs, program rules, …), delete the app's IndexedDB databases and reload
  before concluding the change did not take effect.`;

export const usingTheCaptureAppSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Quirks and paper cuts specific to the DHIS2 Capture app, learned from actually running it. Load this before testing, reproducing or clicking through anything in Capture — its behaviour differs from other DHIS2 apps in ways that quietly produce wrong conclusions.",
  name: "using-the-capture-app",
};
