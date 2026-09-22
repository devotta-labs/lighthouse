import type { CronJobName } from "@/lib/cron";
import { CRON_JOBS } from "@/lib/cron";

const SCHEDULED_JOBS_INTERVAL_MS = 5000;

const HOURLY_INTERVAL_MS = 60 * 60 * 1000;

let started = false;

const runJob = async (name: CronJobName) => {
  try {
    await CRON_JOBS[name]();
  } catch (error) {
    console.error(`Local cron job ${name} failed`, error);
  }
};

export const startLocalCron = () => {
  if (started) {
    return;
  }

  started = true;

  setInterval(() => runJob("scheduled-jobs"), SCHEDULED_JOBS_INTERVAL_MS);
  setInterval(() => runJob("end-expired-runs"), HOURLY_INTERVAL_MS);
  setInterval(() => runJob("cleanup-abandoned-uploads"), HOURLY_INTERVAL_MS);
};
