import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();

crons.cron(
  "end Workbench runs idle for seven days",
  "17 * * * *",
  internal.workbenchLifecycleActions.endExpiredRuns,
  {}
);

export default crons;
