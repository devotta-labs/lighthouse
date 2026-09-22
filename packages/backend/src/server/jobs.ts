import type { Db } from "../db/client";
import { getDb } from "../db/client";
import type { JobArgs } from "../scheduler";
import { claimDueJobs } from "../scheduler";

export type JobHandler = (db: Db, args: JobArgs) => Promise<void>;

const handlers = new Map<string, JobHandler>();

export const registerJob = (name: string, handler: JobHandler) => {
  handlers.set(name, handler);
};

export const runDueJobs = async (db: Db = getDb()): Promise<number> => {
  let processed = 0;

  for (;;) {
    const jobs = await claimDueJobs(db);

    if (jobs.length === 0) {
      return processed;
    }

    await Promise.all(
      jobs.map(async (job) => {
        const handler = handlers.get(job.name);

        if (!handler) {
          console.error(`No handler registered for scheduled job ${job.name}`);

          return;
        }

        try {
          await handler(db, job.args);
        } catch (error) {
          console.error(`Scheduled job ${job.name} failed`, error);
        }
      })
    );

    processed += jobs.length;
  }
};
