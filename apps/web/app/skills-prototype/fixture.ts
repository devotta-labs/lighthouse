export type SkillCategory = "Agent tooling" | "App knowledge";

export interface SkillFileFixture {
  excerpt: string;
  lineCount: number;
  path: string;
}

export interface SkillFixture {
  content: string;
  description: string;
  files: SkillFileFixture[];
  name: string;
}

export interface RegistryEntryFixture {
  category: SkillCategory;
  skill: SkillFixture;
}

const SCREEN_RECORDING_CONTENT = `# Screen recording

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
agent-browser record start <file>.webm
# Record the take without changing the viewport.
agent-browser record stop
\`\`\`

The syntax can change between versions, so do not guess at the flags: load the
current guidance from the CLI itself with \`agent-browser skills get core --full\`,
whose video-recording reference explains the commands, the WebM output format
and the pacing that makes a recording watchable.

Sandbox-specific facts that reference does not cover:

- \`record start\` opens a fresh browser context but fixes the recording size from
  the viewport that is active when it starts. Take a new snapshot after it
  before interacting — refs from an earlier snapshot do not resolve in the new
  context.
- Record at 1512 × 982, the default logical resolution of a 14-inch MacBook
  Pro, with device scale factor left at 1. Do not change the viewport during the
  take: the page may resize while the video canvas stays fixed and becomes
  distorted.
- Before each click, fill, select, check, or uncheck, highlight the target and
  wait 500 ms:
  \`agent-browser batch --bail "highlight @e5" "wait 500" "click @e5"\`.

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

const USING_THE_CAPTURE_APP_CONTENT = `# Using the Capture app

Facts learned from running this app. Everything here is specific to Capture, not
general DHIS2 behaviour.

- Capture caches metadata in IndexedDB. After creating or changing metadata
  (programs, program rules, …), delete the app's IndexedDB databases and reload
  before concluding the change did not take effect.`;

const PROCESS_RECORDING_EXCERPT = `#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const PIXEL_DELTA_THRESHOLD = 12;
const MICRO_PAIR_MAX_AREA = 2000;
const BLINKER_MIN_OCCURRENCES = 8;
const MOTION_MIN_AREA_PX = 25;
const MIN_FREEZE_SECONDS = 3.0;
const KEEP_FREEZE_HEAD_SECONDS = 2.0;
const KEEP_FREEZE_TAIL_SECONDS = 0.75;
const MIN_DROP_SECONDS = 0.25;
const MIN_CHAPTER_SECONDS = 0.3;
const OUTPUT_FPS = 30;
const CAPTION_BAR_HEIGHT = 64;
const CAPTION_FONT_SIZE = 27;
const EXPECTED_WIDTH = 1512;
const EXPECTED_HEIGHT = 982;

function usage() {
  console.error(
    "Usage: node process-recording.mjs <input.webm> <chapters.json> <output.mp4>\\n" +
      '  chapters.json: [{"start": seconds, "end": seconds, "text": "..."}] in raw-recording time'
  );
  process.exit(1);
}`;

const DUMMY_SECTION_TOPICS = [
  "Organisation unit hierarchies",
  "Data elements and category combos",
  "Tracked entity types and attributes",
  "Program stages and sections",
  "Program rules and rule actions",
  "Option sets and option groups",
  "Sharing settings and access levels",
  "Import strategies and merge modes",
  "Metadata dependency export",
  "Troubleshooting common failures",
] as const;

function dummySection(index: number, topic: string): string {
  return `## ${index + 1}. ${topic}

This is placeholder prose for the ${topic.toLowerCase()} section, here purely to
give the page a realistic amount of scroll. A real skill would explain what the
agent must know before touching ${topic.toLowerCase()}, which mistakes are easy
to make, and how to verify the result afterwards. The paragraph repeats a
similar shape in every section so the eye can judge rhythm, spacing and heading
weight rather than the words themselves.

- First dummy fact about ${topic.toLowerCase()}, stated as a single sentence.
- Second dummy fact, slightly longer, so the list shows two-line wrapping
  behaviour inside the content column.
- Third dummy fact with an inline \`code-token\` to check code styling in lists.

\`\`\`bash
d2 api get /api/${index + 1}/example --fields id,name --page-size 50
\`\`\`

Closing paragraph for the section, again just filler: it exists so that each
section is tall enough that the "On this page" rail has real distances to
track while scrolling.`;
}

const LONG_DUMMY_CONTENT = [
  "# Metadata model deep dive (dummy)",
  "Everything below is generated filler. The skill exists only in the prototype fixture so the page can be judged against a long document: ten sections, repeated lists and code blocks, several screens of scroll.",
  ...DUMMY_SECTION_TOPICS.map((topic, index) => dummySection(index, topic)),
].join("\n\n");

export const SKILL_REGISTRY_FIXTURE: readonly RegistryEntryFixture[] = [
  {
    category: "App knowledge",
    skill: {
      content: LONG_DUMMY_CONTENT,
      description:
        "Placeholder skill stuffed with generated sections — it exists only so the prototype can show how a long skill document reads: many headings in the table of contents, long scroll distances, repeated lists and code blocks. Delete together with the prototype.",
      files: [],
      name: "dummy-metadata-deep-dive",
    },
  },
  {
    category: "Agent tooling",
    skill: {
      content: SCREEN_RECORDING_CONTENT,
      description:
        "Capture and publish a screen recording of something happening in a browser — reproducing a bug in an app UI, walking through a workflow, producing video evidence to attach as an artifact. Read this before your first take: it covers the recording tool and viewport, the action timeline to log while recording, and the chaptered render that gets uploaded in place of the raw file.",
      files: [
        {
          excerpt: PROCESS_RECORDING_EXCERPT,
          lineCount: 339,
          path: "references/process-recording.mjs",
        },
      ],
      name: "screen-recording",
    },
  },
  {
    category: "App knowledge",
    skill: {
      content: USING_THE_CAPTURE_APP_CONTENT,
      description:
        "Quirks and paper cuts specific to the DHIS2 Capture app, learned from actually running it. Load this before testing, reproducing or clicking through anything in Capture — its behaviour differs from other DHIS2 apps in ways that quietly produce wrong conclusions.",
      files: [],
      name: "using-the-capture-app",
    },
  },
];

export const SKILL_CATEGORIES: readonly SkillCategory[] = [
  "Agent tooling",
  "App knowledge",
];

export function entriesForCategory(
  category: SkillCategory
): RegistryEntryFixture[] {
  return SKILL_REGISTRY_FIXTURE.filter((entry) => entry.category === category);
}

export function wordCount(content: string): number {
  return content.split(/\s+/).length;
}
