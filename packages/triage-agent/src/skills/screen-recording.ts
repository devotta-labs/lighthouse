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

Record with agent-browser, the same CLI you drive the browser with:
\`agent-browser record start <file>.webm\`, then \`agent-browser record stop\`.

The syntax can change between versions, so do not guess at the flags: load the
current guidance from the CLI itself with \`agent-browser skills get core --full\`,
whose video-recording reference explains the commands, the WebM output format
and the pacing that makes a recording watchable.

Sandbox-specific facts that reference does not cover:

- \`record start\` opens a fresh browser context. Set the viewport after it, and
  take a new snapshot before interacting — refs from an earlier snapshot do not
  resolve in the new context.
- Record at 1512 × 982 (\`agent-browser set viewport 1512 982\`), the default
  logical resolution of a 14-inch MacBook Pro, with device scale factor left
  at 1 — a 2x factor doubles the file size without making text more legible.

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

\`process-recording.mjs\` ships with this skill, in the same directory as this
SKILL.md (\`ls "$HOME"/.*/skills/screen-recording/process-recording.mjs\`
locates it if you lost track of where the skill loaded from):

\`\`\`bash
node <skill-dir>/process-recording.mjs <raw>.webm chapters.json <name>.mp4
\`\`\`

The script deterministically cuts the stretches where the screen sits frozen,
remaps chapter times across the cuts, and burns the chapters into a title bar;
it prints the freezes it found and the kept duration. Read that output: the
result should be dramatically shorter than a slow raw take while still
containing every action. Play-check one frame if unsure, then upload the MP4
with upload_artifact. If the script fails, upload the raw WebM instead and
report what happened via report_harness_feedback.`;

export const screenRecordingSkill: HarnessAgentSkill = {
  content: CONTENT,
  files: [{ content: PROCESS_RECORDING_SCRIPT, path: "process-recording.mjs" }],
  description:
    "Capture and publish a screen recording of something happening in a browser — reproducing a bug in an app UI, walking through a workflow, producing video evidence to attach as an artifact. Read this before your first take: it covers the recording tool and viewport, the action timeline to log while recording, and the chaptered render that gets uploaded in place of the raw file.",
  name: "screen-recording",
};
