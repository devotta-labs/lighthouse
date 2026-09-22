import { expect, test } from "vitest";

import { scheduledJobs } from "../db/schema";
import { cancel, schedule } from "../scheduler";
import { createTestDb } from "../testing/test-db";
import type { JobHandler } from "./jobs";
import { registerJob, runDueJobs } from "./jobs";

const HOUR_MS = 60 * 60 * 1000;

test("runDueJobs runs and removes only due jobs", async () => {
  const db = await createTestDb();
  const seen: string[] = [];

  const handler: JobHandler = async (_db, args) => {
    seen.push(String(args.label));
  };

  registerJob("test.record", handler);

  await schedule(db, "test.record", { label: "due" }, 0);
  await schedule(db, "test.record", { label: "later" }, HOUR_MS);

  const cancelled = await schedule(
    db,
    "test.record",
    { label: "cancelled" },
    0
  );

  await cancel(db, cancelled);

  expect(await runDueJobs(db)).toBe(1);
  expect(seen).toEqual(["due"]);

  const remaining = await db.select().from(scheduledJobs);
  expect(remaining.map((job) => job.args)).toEqual([{ label: "later" }]);
});
