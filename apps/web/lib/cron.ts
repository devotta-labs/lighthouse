import { getDb } from "@workspace/backend/db";
import "@workspace/backend/server/job-handlers";
import { runDueJobs } from "@workspace/backend/server/jobs";
import {
  cleanupAbandonedUploads,
  endExpiredRuns,
} from "@workspace/backend/server/workbench/lifecycle";

export const CRON_JOBS = {
  "cleanup-abandoned-uploads": async () => {
    await cleanupAbandonedUploads(getDb());
  },
  "end-expired-runs": async () => {
    await endExpiredRuns(getDb());
  },
  "scheduled-jobs": async () => {
    await runDueJobs(getDb());
  },
} as const;

export type CronJobName = keyof typeof CRON_JOBS;

export const isCronJobName = (name: string): name is CronJobName =>
  Object.hasOwn(CRON_JOBS, name);
