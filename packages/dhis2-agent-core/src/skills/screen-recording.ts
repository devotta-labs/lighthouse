import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { HarnessAgentSkill } from "@ai-sdk/harness/agent";

import { PACKAGE_DIR } from "../package-dir.ts";

const PROCESS_RECORDING_SCRIPT = readFileSync(
  join(
    PACKAGE_DIR,
    "src",
    "skills",
    "screen-recording",
    "process-recording.mjs"
  ),
  "utf8"
);

const CONTENT = `# Screen recording

A recording is finished when the rendered, chaptered MP4 is uploaded — the raw
WebM is an intermediate, not the artifact. Three stages: record the raw take
while logging a timeline, write a chapters file from that timeline, render and
upload.

## 1. Record the raw take

Start the take at the app's home page and navigate to the affected screen on
camera. The navigation is part of the reproduction: a viewer replaying the
recording needs to see how you found the right metadata and reached that part
of the app, step by step, from the root.

Record with agent-browser, the same CLI you drive the browser with. Set the
viewport before starting the take, then do not change it while recording:

\`\`\`bash
agent-browser set viewport 1512 982
agent-browser record start <file>.webm --cursor
# Record the take without changing the viewport.
agent-browser record stop
\`\`\`

The syntax can change between versions, so do not guess at the flags: load the
current guidance from the CLI itself with \`agent-browser skills get core --full\`,
whose video-recording reference explains the commands, the WebM output format
and the pacing that makes a recording watchable.

Sandbox-specific facts that reference does not cover:

- \`record start\` captures the page that is already open — no new context, no
  navigation unless you pass a URL. Open the app's home page before starting
  the take, then navigate to the affected screen on camera.
- Keep the pointer visible on camera: always pass \`--cursor\` to
  \`record start\` (animated pointer, click ripple) and \`--human\` to
  \`click\`, \`drag\`, and \`mouse move\` (curved approach). Both flags need
  agent-browser >= 0.38; if rejected, run \`agent-browser upgrade\`.
- Record at 1512 × 982, the default logical resolution of a 14-inch MacBook
  Pro, with device scale factor left at 1. Do not change the viewport during the
  take: the page may resize while the video canvas stays fixed and becomes
  distorted.
- Before actions the pointer doesn't reveal — \`press\`, \`keyboard type\`, and
  \`fill\`/\`select\`/\`check\` on an already-focused element — highlight the
  target and wait 500 ms:
  \`agent-browser batch --bail "highlight @e5" "wait 500" "press Enter"\`.
  \`click\`/\`dblclick\`/\`drag\` already show their target through the
  \`--human\` approach and the click ripple; highlight only small or ambiguous
  targets.

While recording, keep a timeline file. Log one line right after
\`record start\`, one after each action a viewer would recognize as a step
(opening an app, submitting a search, clicking the button that triggers the
bug), and one after \`record stop\`:

\`\`\`bash
echo "$(date +%s.%N) opened Import/Export app" >> timeline.txt
\`\`\`

Each line closes the chapter for the action just performed. The timeline is
complete when every chapter boundary you will need in stage 2 has a line.

## 2. Write the chapters file

Write \`chapters.json\`: an array of \`{"start": seconds, "end": seconds,
"text": "..."}\` in raw-recording time, computed from the timeline (epoch minus
the record-start epoch). Chapters run contiguously from 0 to the recording's
end; a typical recording has 3–7.

Chapter text:

- Subjectless imperative, naming what the viewer sees being done:
  "Open the Import/Export app → Export → Tracked entity export".
- The final chapter states the observed result with its evidence:
  "Red toast 'An error occurred while adding the relationship' (HTTP 409,
  E4018) — still only one relationship".
- One line, at most 100 characters — the bar it renders into fits no more.

## 3. Render and upload

\`process-recording.mjs\` ships in the skill's \`references\` directory:

\`\`\`bash
node <skill-dir>/references/process-recording.mjs <raw>.webm chapters.json <name>.mp4
\`\`\`

The script deterministically cuts the stretches where the screen sits frozen,
remaps chapter times across the cuts, and burns the chapters into a title bar;
it prints the freezes it found and the kept duration. Read that output: the
result should be dramatically shorter than a slow raw take while still
containing every action. Play-check at least one frame before uploading. If the
script rejects the dimensions or the frame is distorted, record a new take. For
other processing failures, upload the raw WebM instead and report what happened
via report_harness_feedback.`;

export const screenRecordingSkill: HarnessAgentSkill = {
  content: CONTENT,
  files: [
    {
      content: PROCESS_RECORDING_SCRIPT,
      path: "references/process-recording.mjs",
    },
  ],
  description:
    "Capture and publish a screen recording of something happening in a browser — reproducing a bug in an app UI, walking through a workflow, producing video evidence to attach as an artifact. Read this before your first take: it covers the recording tool and viewport, the action timeline to log while recording, and the chaptered render that gets uploaded in place of the raw file.",
  name: "screen-recording",
};
