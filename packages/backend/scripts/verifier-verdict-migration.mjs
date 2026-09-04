import { readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";

const BATCH_SIZE = 50;
const MIGRATION_MODULE = "verifierVerdictMigration";

// This module is installed only for the migration deploy, then removed before
// the outer `convex deploy` publishes the final application and strict schema.
export const MIGRATION_SOURCE = `
import { defineVerifierVerdictMigration } from "../scripts/verifier-verdict-definition.mjs";
export const migrate = defineVerifierVerdictMigration();
`;

const MIGRATION_NAME = `${MIGRATION_MODULE}:migrate`;
const STATUS_ARGS = JSON.stringify({ names: [MIGRATION_NAME] });

async function waitForMigration(runConvex, wait) {
  for (let attempt = 0; attempt < 300; attempt += 1) {
    const [status] = await runConvex(
      [
        "run",
        "--prod",
        "--component",
        "migrations",
        "lib:getStatus",
        STATUS_ARGS,
      ],
      { json: true }
    );
    if (status?.state === "success") {
      return;
    }
    if (status?.state !== "inProgress") {
      throw new Error(
        `Verifier migration ${status?.state ?? "has no status"}: ${status?.error ?? "redeploy to resume"}`
      );
    }
    await wait(1000);
  }
  throw new Error(
    "Verifier migration is still running. Redeploy to resume verification."
  );
}

export function transitionSchema(source) {
  const verdictField = "verifierVerdict: v.optional(verifierVerdict)";
  const statusField = "status: runStatus,";
  if (
    source.split(verdictField).length !== 2 ||
    source.split(statusField).length !== 2
  ) {
    throw new Error(
      "Schema changed; review the verifier migration before deploying"
    );
  }
  return (
    `import { acceptLegacyVerdicts } from "../scripts/verifier-verdict-definition.mjs";\n${source}`
      .replace(
        verdictField,
        "verifierVerdict: v.optional(acceptLegacyVerdicts(verifierVerdict))"
      )
      // Schema validation rejects active runs and new starts during migration.
      .replace(
        statusField,
        'status: v.union(v.literal("succeeded"), v.literal("failed")),'
      )
  );
}

async function countLegacyVerdicts(runConvex) {
  let cursor = null;
  let count = 0;
  let done = false;
  while (!done) {
    const page = await runConvex(
      [
        "run",
        "--prod",
        "--inline-query",
        `const page = await ctx.db.query("triageRuns").paginate({
          cursor: ${JSON.stringify(cursor)}, numItems: ${BATCH_SIZE}
        });
        return {
          done: page.isDone, cursor: page.continueCursor,
          count: page.page.filter(run => run.verifierVerdict &&
            "duplicateCandidates" in run.verifierVerdict).length
        };`,
      ],
      { json: true }
    );
    count += page.count;
    cursor = page.cursor;
    done = page.done;
  }
  return count;
}

export async function runVerifierMigration({
  convexDirectory,
  runConvex,
  wait = setTimeout,
}) {
  const count = await countLegacyVerdicts(runConvex);
  if (count === 0) {
    // A previous build may have converted the last old verdict while the
    // component was still processing later pages. Finish that worker before
    // the outer deployment removes its migration function.
    const spec = await runConvex(["function-spec", "--prod"], { json: true });
    if (
      spec.functions.some(
        (fn) => fn.identifier === `${MIGRATION_MODULE}.js:migrate`
      )
    ) {
      await runConvex(["run", "--prod", MIGRATION_NAME, "{}"]);
      await waitForMigration(runConvex, wait);
    }
    return { migrated: 0 };
  }

  const active = await runConvex(
    [
      "run",
      "--prod",
      "--inline-query",
      `const queued = await ctx.db.query("triageRuns")
        .withIndex("by_status", q => q.eq("status", "queued")).first();
      const running = await ctx.db.query("triageRuns")
        .withIndex("by_status", q => q.eq("status", "running")).first();
      return Boolean(queued || running);`,
    ],
    { json: true }
  );
  if (active) {
    throw new Error(
      "Verifier migration requires no queued or running triage runs. Redeploy when they have finished."
    );
  }

  const schemaPath = join(convexDirectory, "schema.ts");
  const migrationPath = join(convexDirectory, `${MIGRATION_MODULE}.ts`);
  const finalSchema = await readFile(schemaPath, "utf8");
  const transitionalSchema = transitionSchema(finalSchema);
  await writeFile(migrationPath, MIGRATION_SOURCE, { flag: "wx" });
  try {
    await writeFile(schemaPath, transitionalSchema);
    await runConvex([
      "deploy",
      "--yes",
      "--typecheck",
      "disable",
      "--codegen",
      "disable",
    ]);
    await runConvex(["run", "--prod", MIGRATION_NAME, '{"dryRun":true}']);
    await runConvex(["run", "--prod", MIGRATION_NAME, "{}"]);
    await waitForMigration(runConvex, wait);
    if ((await countLegacyVerdicts(runConvex)) !== 0) {
      throw new Error(
        "Legacy verifier verdicts remain; refusing the final schema deploy"
      );
    }
  } finally {
    await writeFile(schemaPath, finalSchema);
    await unlink(migrationPath);
  }
  return { migrated: count };
}
