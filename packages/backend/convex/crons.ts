import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();

crons.cron(
  "end Workbench runs idle for seven days",
  "17 * * * *",
  internal.workbenchLifecycleActions.endExpiredRuns,
  {}
);

crons.cron(
  "remove abandoned Workbench uploads",
  "37 * * * *",
  internal.workbenchLifecycle.cleanupAbandonedUploads,
  { status: "pending" }
);

crons.cron(
  "prune run diagnostics after thirty days",
  "47 3 * * *",
  internal.runTelemetry.prune,
  {}
);

export default crons;
