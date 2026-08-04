import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const triageDir = join(packageDir, "triage");

export async function buildGraders(options?: {
  write?: boolean;
}): Promise<number> {
  const entries = (await readdir(triageDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(triageDir, entry.name, "tests", "grader.ts"))
    .sort();
  await build({
    bundle: true,
    entryNames: "[dir]/grader",
    entryPoints: entries,
    format: "esm",
    minify: true,
    outbase: triageDir,
    outdir: triageDir,
    outExtension: { ".js": ".mjs" },
    platform: "node",
    target: "node24",
    write: options?.write ?? true,
  });
  return entries.length;
}

if (process.argv[1]?.endsWith("build-graders.ts")) {
  const count = await buildGraders();
  console.log(`Built ${count} task graders`);
}
