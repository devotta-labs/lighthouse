import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

const CONTENT = `# Screen recording

Record with agent-browser, the same CLI you drive the browser with:
\`agent-browser record start <file>.webm\`, then \`agent-browser record stop\`.
Upload the resulting WebM file directly when a recording is required. Do not
convert the recording to MP4, GIF, or another format unless another requirement
explicitly calls for that format.

The syntax can change between versions, so do not guess at the flags: load the
current guidance from the CLI itself with \`agent-browser skills get core --full\`,
whose video-recording reference explains the commands, the WebM output format
and the pacing that makes a recording watchable.

One thing that reference does not cover, because it is specific to this sandbox:

- \`record start\` opens a fresh browser context. Set the viewport after it, and
  take a new snapshot before interacting — refs from an earlier snapshot do not
  resolve in the new context.

## Viewport

Record at 1512 × 982, the default logical resolution of a 14-inch MacBook Pro,
so the recording shows the app at the size a real user sees it:

\`\`\`bash
agent-browser set viewport 1512 982
\`\`\`

Leave the device scale factor at 1. A 2x factor doubles the file size without
making text in video more legible.`;

export const screenRecordingSkill: HarnessAgentSkill = {
  content: CONTENT,
  description:
    "Capture a screen recording of something happening in a browser — reproducing a bug in an app UI, walking through a workflow, producing video evidence to attach as an artifact. Read this before your first take: it covers which tool to record with, recording behavior, and the viewport to record at.",
  name: "screen-recording",
};
