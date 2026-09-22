import { asc, eq, inArray, lte } from "drizzle-orm";

import type { Db } from "./db/client";
import { scheduledJobs } from "./db/schema";

export type JobArgs = Record<
  string,
  boolean | null | number | string | undefined
>;

export const schedule = async (
  db: Db,
  name: string,
  args: JobArgs,
  delayMs: number
): Promise<string> => {
  const [job] = await db
    .insert(scheduledJobs)
    .values({ args, name, runAt: Date.now() + delayMs })
    .returning({ id: scheduledJobs.id });

  if (!job) {
    throw new Error("Could not schedule job");
  }

  return job.id;
};

export const cancel = async (db: Db, jobId: string) => {
  await db.delete(scheduledJobs).where(eq(scheduledJobs.id, jobId));
};

const CLAIM_BATCH_SIZE = 25;

export interface ClaimedJob {
  args: JobArgs;
  id: string;
  name: string;
}

export const claimDueJobs = async (db: Db): Promise<ClaimedJob[]> => {
  const dueJobs = db
    .select({ id: scheduledJobs.id })
    .from(scheduledJobs)
    .where(lte(scheduledJobs.runAt, Date.now()))
    .orderBy(asc(scheduledJobs.runAt))
    .limit(CLAIM_BATCH_SIZE)
    .for("update", { skipLocked: true });

  return await db
    .delete(scheduledJobs)
    .where(inArray(scheduledJobs.id, dueJobs))
    .returning({
      args: scheduledJobs.args,
      id: scheduledJobs.id,
      name: scheduledJobs.name,
    });
};
