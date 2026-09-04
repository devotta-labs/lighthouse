import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { migrateVerifierVerdict } from "./verifier-verdict-data.mjs";
import {
  MIGRATION_SOURCE,
  runVerifierMigration,
  transitionSchema,
} from "./verifier-verdict-migration.mjs";

const FINAL_SCHEMA = await readFile(
  new URL("../convex/schema.ts", import.meta.url),
  "utf8"
);

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "verifier-migration-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, "schema.ts"), FINAL_SCHEMA);
  return directory;
}

async function assertRestored(directory) {
  assert.equal(
    await readFile(join(directory, "schema.ts"), "utf8"),
    FINAL_SCHEMA
  );
  assert.deepEqual(await readdir(directory), ["schema.ts"]);
}

test("migration preserves all historical evidence and removes the old field", () => {
  const candidate = {
    confidence: "medium",
    rationale: "The same error appears, but the version differs.",
    snippet: "Cannot save the event.",
    source: "jira",
    title: "Event save error",
    url: "https://jira.dhis2.org/browse/DHIS2-1",
  };
  const verdict = {
    duplicateCandidates: [candidate],
    gate: "passed",
    rationale: "The ticket has enough steps to test.",
    sources: [{ title: candidate.title, url: candidate.url }],
    summary: "Attempt reproduction.",
  };
  const result = migrateVerifierVerdict(verdict);
  assert.deepEqual(result, {
    gate: verdict.gate,
    rationale: verdict.rationale,
    relatedItems: [{ ...candidate, relation: "potential_duplicate" }],
    sources: verdict.sources,
    summary: verdict.summary,
  });
  assert.deepEqual(verdict.duplicateCandidates, [candidate]);
  assert.equal(migrateVerifierVerdict(result), null);
  assert.equal(migrateVerifierVerdict(undefined), null);
});

test("migration handles empty findings and refuses ambiguous mixed records", () => {
  assert.deepEqual(migrateVerifierVerdict({ duplicateCandidates: [] }), {
    relatedItems: [],
  });
  const current = {
    relatedItems: [
      { relation: "related", source: "other", confidence: "high" },
    ],
  };
  assert.equal(migrateVerifierVerdict(current), null);
  assert.throws(
    () => migrateVerifierVerdict({ ...current, duplicateCandidates: [] }),
    /both old and new/
  );
});

test("clean deployments skip temporary schema and migration deployment", async (t) => {
  const directory = await fixture(t);
  const calls = [];
  const result = await runVerifierMigration({
    convexDirectory: directory,
    runConvex: (args) => {
      calls.push(args);
      if (args[0] === "function-spec") {
        return { functions: [] };
      }
      return { done: true, cursor: "", count: 0 };
    },
  });
  assert.equal(result.migrated, 0);
  assert.equal(calls.length, 2);
  assert.equal(calls[0][0], "run");
  await assertRestored(directory);
});

test("a retry waits for an existing component worker even after all old verdicts are converted", async (t) => {
  const directory = await fixture(t);
  const calls = [];
  const responses = [
    { done: true, cursor: "", count: 0 },
    { functions: [{ identifier: "verifierVerdictMigration.js:migrate" }] },
    null,
    [{ state: "inProgress" }],
    [{ state: "success" }],
  ];
  await runVerifierMigration({
    convexDirectory: directory,
    wait: async () => {},
    runConvex: (args) => {
      calls.push(args);
      return responses.shift();
    },
  });
  assert.equal(responses.length, 0);
  assert.equal(
    calls.some((args) => args[0] === "deploy"),
    false
  );
  assert.ok(calls[4].includes("lib:getStatus"));
  await assertRestored(directory);
});

test("active runs stop the migration before any deployment or local edits", async (t) => {
  const directory = await fixture(t);
  let calls = 0;
  await assert.rejects(
    runVerifierMigration({
      convexDirectory: directory,
      runConvex: (args) => {
        assert.equal(args[0], "run");
        calls += 1;
        return calls === 1 ? { done: true, cursor: "", count: 1 } : true;
      },
    }),
    /no queued or running/
  );
  assert.equal(calls, 2);
  await assertRestored(directory);
});

test("deployment dry-runs the component, waits for success, verifies, and restores", async (t) => {
  const directory = await fixture(t);
  const calls = [];
  const responses = [
    { done: false, cursor: "audit-2", count: 2 },
    { done: true, cursor: "", count: 1 },
    false,
    null,
    null,
    null,
    [{ state: "inProgress" }],
    [{ state: "success" }],
    { done: false, cursor: "verify-2", count: 0 },
    { done: true, cursor: "", count: 0 },
  ];
  const result = await runVerifierMigration({
    convexDirectory: directory,
    wait: async () => {},
    runConvex: async (args) => {
      calls.push(args);
      if (args[0] === "deploy") {
        assert.equal(
          await readFile(join(directory, "schema.ts"), "utf8"),
          transitionSchema(FINAL_SCHEMA)
        );
        assert.equal(
          await readFile(
            join(directory, "verifierVerdictMigration.ts"),
            "utf8"
          ),
          MIGRATION_SOURCE
        );
      }
      return responses.shift();
    },
  });
  assert.equal(result.migrated, 3);
  assert.equal(responses.length, 0);
  assert.deepEqual(JSON.parse(calls[4][3]), { dryRun: true });
  assert.deepEqual(JSON.parse(calls[5][3]), {});
  assert.ok(calls[6].includes("lib:getStatus"));
  assert.ok(calls[1][3].includes('cursor: "audit-2"'));
  assert.ok(calls[9][3].includes('cursor: "verify-2"'));
  await assertRestored(directory);
});

test("failed component work blocks the final deploy and retries without resetting progress", async (t) => {
  const directory = await fixture(t);
  let failed = true;
  const starts = [];
  const runConvex = (args) => {
    if (args.includes("lib:getStatus")) {
      return [
        {
          state: failed ? "failed" : "success",
          error: failed ? "Write failed" : undefined,
        },
      ];
    }
    if (args[2] === "verifierVerdictMigration:migrate") {
      starts.push(JSON.parse(args[3]));
      return null;
    }
    if (args[0] === "deploy") {
      return null;
    }
    if (args[3].includes("const queued")) {
      return false;
    }
    return {
      done: true,
      cursor: "",
      count: failed || starts.length < 4 ? 1 : 0,
    };
  };
  await assert.rejects(
    runVerifierMigration({ convexDirectory: directory, runConvex }),
    /Write failed/
  );
  await assertRestored(directory);
  failed = false;
  assert.equal(
    (await runVerifierMigration({ convexDirectory: directory, runConvex }))
      .migrated,
    1
  );
  assert.deepEqual(starts, [{ dryRun: true }, {}, { dryRun: true }, {}]);
  await assertRestored(directory);
});

test("remaining legacy records prevent a successful migration result", async (t) => {
  const directory = await fixture(t);
  const responses = [
    { done: true, cursor: "", count: 1 },
    false,
    null,
    null,
    null,
    [{ state: "success" }],
    { done: true, cursor: "", count: 1 },
  ];
  await assert.rejects(
    runVerifierMigration({
      convexDirectory: directory,
      runConvex: () => responses.shift(),
    }),
    /refusing the final schema deploy/
  );
  await assertRestored(directory);
});

test("schema changes fail closed instead of silently patching the wrong field", () => {
  assert.throws(() => transitionSchema("unrelated schema"), /Schema changed/);
  assert.throws(
    () => transitionSchema(FINAL_SCHEMA + FINAL_SCHEMA),
    /Schema changed/
  );
});
