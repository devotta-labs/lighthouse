import { readdir } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { build } from "esbuild"

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..")
const triageDir = join(packageDir, "triage")

export async function buildGraders(options?: {
  write?: boolean
}): Promise<number> {
  const entries = (await readdir(triageDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(triageDir, entry.name, "tests", "grader.ts"))
    .sort()
  await build({
    entryPoints: entries,
    outdir: triageDir,
    outbase: triageDir,
    entryNames: "[dir]/grader",
    outExtension: { ".js": ".mjs" },
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    minify: true,
    write: options?.write ?? true,
  })
  return entries.length
}

if (process.argv[1]?.endsWith("build-graders.ts")) {
  const count = await buildGraders()
  console.log(`Built ${count} task graders`)
}
