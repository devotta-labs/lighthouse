import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();

crons.hourly(
  "end Workbench runs idle for seven days",
  { minuteUTC: 17 },
  internal.workbenchLifecycleActions.endExpiredRuns
);

export default crons;
