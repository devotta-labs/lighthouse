#!/usr/bin/env node

import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const PIXEL_DELTA_THRESHOLD = 12;

const MICRO_PAIR_MAX_AREA = 2000;

const BLINKER_MIN_OCCURRENCES = 8;

const MOTION_MIN_AREA_PX = 25;

const MIN_FREEZE_SECONDS = 3;

const KEEP_FREEZE_HEAD_SECONDS = 2;

const KEEP_FREEZE_TAIL_SECONDS = 0.75;

const MIN_DROP_SECONDS = 0.25;

const MIN_CHAPTER_SECONDS = 0.3;

const OUTPUT_FPS = 30;

const CAPTION_BAR_HEIGHT = 64;

const CAPTION_FONT_SIZE = 27;

const EXPECTED_WIDTH = 1512;

const EXPECTED_HEIGHT = 982;

const usage = () => {
  console.error(
    "Usage: node process-recording.mjs <input.webm> <chapters.json> <output.mp4>\n" +
      '  chapters.json: [{"start": seconds, "end": seconds, "text": "..."}] in raw-recording time'
  );
  process.exit(1);
};

const probeVideo = (file) => {
  const res = spawnSync("ffmpeg", ["-hide_banner", "-i", file], {
    encoding: "utf-8",
  });

  const header = res.stderr ?? "";
  const streamLine = header.split("\n").find((line) => line.includes("Video:"));
  const dims = streamLine?.match(/(?<width>\d{2,5})x(?<height>\d{2,5})/u);
  const fpsMatch = streamLine?.match(/(?<fps>[\d.]+) fps/u);

  if (!(dims && fpsMatch)) {
    throw new Error(
      `Could not parse video stream info from ffmpeg:\n${header}`
    );
  }

  return {
    fps: Number(fpsMatch[1]),
    height: Number(dims[2]),
    width: Number(dims[1]),
  };
};

const scanFramePairs = async (file, width, height, onPair) => {
  const frameSize = width * height;

  const proc = spawn("ffmpeg", [
    "-v",
    "error",
    "-i",
    file,
    "-map",
    "0:v:0",
    "-f",
    "rawvideo",
    "-pix_fmt",
    "gray",
    "-",
  ]);

  let stderr = "";
  proc.stderr.on("data", (chunk) => {
    stderr += chunk;
  });

  let prev = null;
  let current = Buffer.alloc(frameSize);
  let filled = 0;
  let frameCount = 0;

  for await (const chunk of proc.stdout) {
    let offset = 0;

    while (offset < chunk.length) {
      const take = Math.min(frameSize - filled, chunk.length - offset);
      chunk.copy(current, filled, offset, offset + take);
      filled += take;
      offset += take;

      if (filled === frameSize) {
        if (prev) {
          onPair(frameCount, prev, current);
        }

        const recycled = prev ?? Buffer.alloc(frameSize);
        prev = current;
        current = recycled;
        filled = 0;
        frameCount += 1;
      }
    }
  }

  const [exitCode] = await once(proc, "close");

  if (exitCode !== 0) {
    throw new Error(`ffmpeg frame decode failed (exit ${exitCode}): ${stderr}`);
  }

  return frameCount;
};

const detectFreezes = async (file, width, height, fps) => {
  const pixelCount = width * height;
  const changeCounts = new Uint16Array(pixelCount);
  const pairArea = [];

  const frameCount = await scanFramePairs(file, width, height, (_, a, b) => {
    const changed = [];

    for (let i = 0; i < pixelCount; i += 1) {
      if (Math.abs(a[i] - b[i]) > PIXEL_DELTA_THRESHOLD) {
        changed.push(i);
      }
    }

    pairArea.push(changed.length);

    if (changed.length <= MICRO_PAIR_MAX_AREA) {
      for (const i of changed) {
        changeCounts[i] += 1;
      }
    }
  });

  const blinker = new Uint8Array(pixelCount);
  let blinkerPixels = 0;

  for (let i = 0; i < pixelCount; i += 1) {
    if (changeCounts[i] >= BLINKER_MIN_OCCURRENCES) {
      blinker[i] = 1;
      blinkerPixels += 1;
    }
  }

  const motionFrames = [];
  let pairIndex = 0;
  await scanFramePairs(file, width, height, (frameIndex, a, b) => {
    let significant = 0;

    if (pairArea[pairIndex] >= MOTION_MIN_AREA_PX) {
      for (let i = 0; i < pixelCount; i += 1) {
        if (Math.abs(a[i] - b[i]) > PIXEL_DELTA_THRESHOLD && !blinker[i]) {
          significant += 1;

          if (significant >= MOTION_MIN_AREA_PX) {
            break;
          }
        }
      }
    }

    if (significant >= MOTION_MIN_AREA_PX) {
      motionFrames.push(frameIndex);
    }

    pairIndex += 1;
  });

  const duration = frameCount / fps;
  const freezes = [];
  let cursor = 0;

  for (const frameIndex of motionFrames) {
    const t = frameIndex / fps;

    if (t - cursor >= MIN_FREEZE_SECONDS) {
      freezes.push({ end: t, start: cursor });
    }

    cursor = t;
  }

  if (duration - cursor >= MIN_FREEZE_SECONDS) {
    freezes.push({ end: duration, start: cursor });
  }

  return { blinkerPixels, duration, freezes };
};

const computeKeepSegments = (freezes, duration) => {
  const dropRanges = freezes.flatMap(({ start, end }) => {
    const range = {
      end: end - KEEP_FREEZE_TAIL_SECONDS,
      start: start + KEEP_FREEZE_HEAD_SECONDS,
    };

    return range.end - range.start > MIN_DROP_SECONDS ? [range] : [];
  });

  const segments = [];
  let cursor = 0;

  for (const { start, end } of dropRanges) {
    if (start > cursor) {
      segments.push({ end: Math.min(start, duration), start: cursor });
    }

    cursor = Math.max(cursor, end);
  }

  if (cursor < duration) {
    segments.push({ end: duration, start: cursor });
  }

  return segments;
};

const remapTime = (t, keepSegments) => {
  let acc = 0;

  for (const { start, end } of keepSegments) {
    if (t < start) {
      return acc;
    }

    if (t <= end) {
      return acc + (t - start);
    }

    acc += end - start;
  }

  return acc;
};

const toAssTime = (seconds) => {
  const s = Math.max(0, seconds);
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(Math.floor(s % 60)).padStart(2, "0");
  const cs = String(Math.round((s % 1) * 100)).padStart(2, "0");

  return `${h}:${m}:${sec}.${cs}`;
};

const buildAss = (chapters, keepSegments, width, height) => {
  const entries = [];

  for (const { start, end, text } of chapters) {
    const newStart = remapTime(start, keepSegments);
    const newEnd = remapTime(end, keepSegments);

    if (newEnd - newStart < MIN_CHAPTER_SECONDS) {
      continue;
    }

    entries.push({ end: newEnd, start: newStart, text });
  }

  entries.sort((a, b) => a.start - b.start);

  for (let i = 0; i < entries.length - 1; i += 1) {
    if (entries[i].end > entries[i + 1].start) {
      entries[i].end = entries[i + 1].start;
    }
  }

  const marginV = Math.round((CAPTION_BAR_HEIGHT - CAPTION_FONT_SIZE) / 2) + 4;

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height + CAPTION_BAR_HEIGHT}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Caption,Helvetica Neue,${CAPTION_FONT_SIZE},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,8,20,20,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events = entries
    .map(
      (e) =>
        `Dialogue: 0,${toAssTime(e.start)},${toAssTime(e.end)},Caption,,0,0,0,,${e.text.replaceAll("\n", "\\N")}`
    )
    .join("\n");

  return `${header}${events}\n`;
};

const runFfmpeg = (args, what) => {
  const res = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-y", ...args],
    {
      encoding: "utf-8",
    }
  );

  if (res.status !== 0) {
    throw new Error(
      `ffmpeg failed to ${what} (exit ${res.status}): ${res.stderr}`
    );
  }
};

const main = async () => {
  const [inputPath, chaptersPath, outputPath] = process.argv.slice(2);

  if (!(inputPath && chaptersPath && outputPath)) {
    usage();
  }

  const chapters = JSON.parse(readFileSync(chaptersPath, "utf-8"));

  const { width, height, fps } = probeVideo(inputPath);

  if (width !== EXPECTED_WIDTH || height !== EXPECTED_HEIGHT) {
    throw new Error(
      `Expected a ${EXPECTED_WIDTH}x${EXPECTED_HEIGHT} recording, got ${width}x${height}. ` +
        "Set the viewport before record start and do not change it during the take."
    );
  }

  const { blinkerPixels, duration, freezes } = await detectFreezes(
    inputPath,
    width,
    height,
    fps
  );

  console.log(
    `Input: ${inputPath} (${duration.toFixed(2)}s, ${width}x${height} @ ${fps}fps, ${blinkerPixels} blinker px)`
  );

  for (const f of freezes) {
    console.log(
      `  freeze: ${f.start.toFixed(2)}s -> ${f.end.toFixed(2)}s (${(f.end - f.start).toFixed(2)}s)`
    );
  }

  const keepSegments = computeKeepSegments(freezes, duration);

  const keptDuration = keepSegments.reduce(
    (acc, s) => acc + (s.end - s.start),
    0
  );

  console.log(
    `Keeping ${keepSegments.length} segments, ${keptDuration.toFixed(2)}s of ${duration.toFixed(2)}s`
  );

  const workDir = path.dirname(path.resolve(outputPath));
  const assPath = path.join(workDir, "chapters-remapped.ass");
  writeFileSync(assPath, buildAss(chapters, keepSegments, width, height));

  const selectExpr = keepSegments
    .map(({ start, end }) => `between(t,${start.toFixed(3)},${end.toFixed(3)})`)
    .join("+");

  runFfmpeg(
    [
      "-i",
      inputPath,
      "-map",
      "0:v:0",
      "-vf",
      `fps=${OUTPUT_FPS},select='${selectExpr}',setpts=N/(${OUTPUT_FPS}*TB),pad=iw:ih+${CAPTION_BAR_HEIGHT}:0:${CAPTION_BAR_HEIGHT}:black,ass=${assPath}`,
      "-an",
      "-c:v",
      "libx264",
      "-preset",
      "medium",
      "-crf",
      "20",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      outputPath,
    ],
    "render the trimmed, captioned recording"
  );

  const finalDuration = keepSegments.length ? keptDuration : duration;
  console.log(`Output: ${outputPath} (~${finalDuration.toFixed(2)}s)`);
};

await main();
