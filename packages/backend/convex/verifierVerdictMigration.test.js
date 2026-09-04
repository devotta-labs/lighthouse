import migrationsTest from "@convex-dev/migrations/test";
import {
  defineSchema,
  defineTable,
  makeFunctionReference,
} from "convex/server";
import { v } from "convex/values";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import {
  acceptLegacyVerdicts,
  defineVerifierVerdictMigration,
} from "../scripts/verifier-verdict-definition.mjs";
import { verifierVerdict } from "./schema";

const migration = makeFunctionReference("verifierVerdictMigration:migrate");
const modules = {
  ...import.meta.glob("./**/*.ts"),
  "./verifierVerdictMigration.ts": () => ({
    migrate: defineVerifierVerdictMigration(),
  }),
};
const schema = defineSchema({
  triageRuns: defineTable({
    status: v.union(v.literal("succeeded"), v.literal("failed")),
    verifierVerdict: v.optional(acceptLegacyVerdicts(verifierVerdict)),
  }),
});
const oldVerdict = {
  gate: "passed",
  summary: "Attempt reproduction.",
  rationale: "The ticket has enough steps to test.",
  sources: [],
  duplicateCandidates: [
    {
      confidence: "medium",
      rationale: "The same error appears in another version.",
      snippet: "Cannot save.",
      source: "jira",
      title: "Save error",
      url: "https://jira.dhis2.org/browse/DHIS2-1",
    },
  ],
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("the real component rolls back a dry run, migrates multiple batches, and skips completed work", async () => {
  const t = convexTest(schema, modules);
  migrationsTest.register(t);
  const ids = await t.run(async (ctx) => {
    const inserted = [];
    for (let index = 0; index < 55; index += 1) {
      inserted.push(
        await ctx.db.insert("triageRuns", {
          status: "succeeded",
          verifierVerdict: oldVerdict,
        })
      );
    }
    inserted.push(await ctx.db.insert("triageRuns", { status: "failed" }));
    return inserted;
  });
  await t.mutation(migration, { dryRun: true });
  const afterDryRun = await t.run((ctx) => ctx.db.get(ids[0]));
  expect(afterDryRun.verifierVerdict).toEqual(oldVerdict);

  await t.mutation(migration, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const migrated = await t.run((ctx) => ctx.db.query("triageRuns").collect());
  for (const row of migrated.slice(0, 55)) {
    const { duplicateCandidates, ...rest } = oldVerdict;
    expect(row.verifierVerdict).toEqual({
      ...rest,
      relatedItems: duplicateCandidates.map((item) => ({
        ...item,
        relation: "potential_duplicate",
      })),
    });
  }
  expect(migrated[55].verifierVerdict).toBeUndefined();
  await t.mutation(migration, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await t.run((ctx) => ctx.db.query("triageRuns").collect())).toEqual(
    migrated
  );
});

test("the transitional schema rejects new runs and the final schema rejects old verdicts", async () => {
  const t = convexTest(schema, modules);
  for (const status of ["queued", "running"]) {
    await expect(
      t.run((ctx) => ctx.db.insert("triageRuns", { status }))
    ).rejects.toThrow();
  }
  const final = convexTest(
    defineSchema({
      triageRuns: defineTable({ verifierVerdict }),
    }),
    modules
  );
  await expect(
    final.run((ctx) =>
      ctx.db.insert("triageRuns", { verifierVerdict: oldVerdict })
    )
  ).rejects.toThrow();
});
