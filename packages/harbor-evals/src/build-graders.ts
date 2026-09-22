import { readdir } from "node:fs/promises";
import nodePath from "node:path";

import { build } from "esbuild";

const { join } = nodePath;

const packageDir = join(import.meta.dirname, "..");

const triageDir = join(packageDir, "triage");

export const buildGraders = async (options?: {
  write?: boolean;
}): Promise<number> => {
  const directoryEntries = await readdir(triageDir, { withFileTypes: true });

  const entries = directoryEntries
    .flatMap((entry) =>
      entry.isDirectory()
        ? [join(triageDir, entry.name, "tests", "grader.ts")]
        : []
    )
    .toSorted();

  await build({
    bundle: true,
    entryNames: "[dir]/grader",
    entryPoints: entries,
    format: "esm",
    minify: true,
    outExtension: { ".js": ".mjs" },
    outbase: triageDir,
    outdir: triageDir,
    platform: "node",
    target: "node24",
    write: options?.write ?? true,
  });

  return entries.length;
};

if (process.argv[1]?.endsWith("build-graders.ts")) {
  const count = await buildGraders();
  console.log(`Built ${count} task graders`);
}
