import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `

## Good to know
- Capture caches metadata in IndexedDB. After creating or changing metadata
  (programs, program rules, …), delete the app's IndexedDB databases and reload
  before concluding the change did not take effect.
- Saving a new person can open a "Possible duplicates found" dialog instead of
  sending \`POST /api/tracker\`. Select "Save as new" before concluding that the
  save failed.
- The Capture app replaces the legacy Tracker Capture app, which is no longer
  maintained. For issues reported against Tracker Capture, verify whether the
  same behavior occurs in Capture before concluding that the issue still
  applies.`;

export const usingTheCaptureAppSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Capture is the DHIS2 front end for registering and working with tracker data. Load this before testing or reproducing issues in Capture, clicking through the app, or working with tracker data.",
  name: "using-the-capture-app",
};
