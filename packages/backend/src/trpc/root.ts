import { createCallerFactory, router } from "./init";
import { codexCredentialsRouter } from "./routers/codex-credentials";
import { databasesRouter } from "./routers/databases";
import { harnessSettingsRouter } from "./routers/harness-settings";
import { invitesRouter } from "./routers/invites";
import { jiraRouter } from "./routers/jira";
import { onboardingRouter } from "./routers/onboarding";
import { runsRouter } from "./routers/runs";
import { ticketsRouter } from "./routers/tickets";
import { usersRouter } from "./routers/users";
import { workbenchRunsRouter } from "./routers/workbench-runs";
import { workbenchSharingRouter } from "./routers/workbench-sharing";

export const appRouter = router({
  codexCredentials: codexCredentialsRouter,
  databases: databasesRouter,
  harnessSettings: harnessSettingsRouter,
  invites: invitesRouter,
  jira: jiraRouter,
  onboarding: onboardingRouter,
  runs: runsRouter,
  tickets: ticketsRouter,
  users: usersRouter,
  workbenchRuns: workbenchRunsRouter,
  workbenchSharing: workbenchSharingRouter,
});

export type AppRouter = typeof appRouter;

export const createCaller = createCallerFactory(appRouter);
