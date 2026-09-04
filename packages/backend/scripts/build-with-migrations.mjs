import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { runVerifierMigration } from "./verifier-verdict-migration.mjs";

// Invoked by production `convex deploy --cmd`, which supplies the selected
// deployment's canonical URLs for the frontend build.
if (!process.env.CONVEX_DEPLOY_KEY?.startsWith("prod:")) {
  throw new Error(
    "The migration build requires a production CONVEX_DEPLOY_KEY"
  );
}

const backendDirectory = fileURLToPath(new URL("..", import.meta.url));

// Finish the frontend build before making any changes to production data.
execFileSync("pnpm", ["run", "build"], {
  cwd: fileURLToPath(new URL("../../../apps/web", import.meta.url)),
  stdio: "inherit",
});

const result = await runVerifierMigration({
  convexDirectory: fileURLToPath(new URL("../convex", import.meta.url)),
  runConvex: (args, { json = false } = {}) => {
    const output = execFileSync("pnpm", ["exec", "convex", ...args], {
      cwd: backendDirectory,
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
      stdio: json ? ["ignore", "pipe", "inherit"] : "inherit",
    });
    return json ? JSON.parse(output) : null;
  },
});
process.stdout.write(
  `Verifier migration complete: ${result.migrated} verdicts migrated.\n`
);
