/// <reference types="vite/client" />

import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { WORKBENCH_MAX_SHARED_PORTS } from "../src/workbench";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";

const modules = import.meta.glob("./**/*.ts");

const createRun = async (
  t: ReturnType<typeof convexTest>
): Promise<Id<"workbenchRuns">> =>
  await t.run(
    async (ctx) =>
      await ctx.db.insert("workbenchRuns", {
        harness: "claude-code",
        prompt: "test",
        startedByUserId: "user",
        status: "running",
      })
  );

test("a run can share several ports but no more than the sandbox route budget", async () => {
  const t = convexTest(schema, modules);
  const runId = await createRun(t);
  const expiresAt = Date.now() + 60_000;

  for (const port of [8080, 3000, 5173].slice(0, WORKBENCH_MAX_SHARED_PORTS)) {
    await t.mutation(internal.workbenchSharing.recordSharedInstance, {
      expiresAt,
      port,
      runId,
      url: `https://share-${port}.vercel.run`,
    });
  }

  await expect(
    t.mutation(internal.workbenchSharing.recordSharedInstance, {
      expiresAt,
      port: 9000,
      runId,
      url: "https://share-9000.vercel.run",
    })
  ).rejects.toThrow(
    `A run can share at most ${WORKBENCH_MAX_SHARED_PORTS} ports at once`
  );
});

test("re-sharing an already-shared port still works at the limit", async () => {
  const t = convexTest(schema, modules);
  const runId = await createRun(t);
  const expiresAt = Date.now() + 60_000;

  for (const port of [8080, 3000, 5173].slice(0, WORKBENCH_MAX_SHARED_PORTS)) {
    await t.mutation(internal.workbenchSharing.recordSharedInstance, {
      expiresAt,
      port,
      runId,
      url: `https://share-${port}.vercel.run`,
    });
  }

  const renewed = expiresAt + 60_000;
  await t.mutation(internal.workbenchSharing.recordSharedInstance, {
    expiresAt: renewed,
    port: 8080,
    runId,
    url: "https://share-8080.vercel.run",
  });
  expect(
    await t.query(internal.workbenchSharing.shareRecordExpiresAt, {
      port: 8080,
      runId,
    })
  ).toBe(renewed);
});

test("expired shares do not count toward the limit", async () => {
  const t = convexTest(schema, modules);
  const runId = await createRun(t);
  const expiresAt = Date.now() + 60_000;

  await t.mutation(internal.workbenchSharing.recordSharedInstance, {
    expiresAt: Date.now() - 1000,
    port: 8080,
    runId,
    url: "https://share-8080.vercel.run",
  });
  for (const port of [3000, 5173].slice(0, WORKBENCH_MAX_SHARED_PORTS - 1)) {
    await t.mutation(internal.workbenchSharing.recordSharedInstance, {
      expiresAt,
      port,
      runId,
      url: `https://share-${port}.vercel.run`,
    });
  }

  await t.mutation(internal.workbenchSharing.recordSharedInstance, {
    expiresAt,
    port: 9000,
    runId,
    url: "https://share-9000.vercel.run",
  });
});
