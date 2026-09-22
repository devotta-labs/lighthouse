/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as auth from "../auth.js";
import type * as authHelpers from "../authHelpers.js";
import type * as bootstrapAdmin from "../bootstrapAdmin.js";
import type * as codexCredentials from "../codexCredentials.js";
import type * as crons from "../crons.js";
import type * as databases from "../databases.js";
import type * as harbor from "../harbor.js";
import type * as harnessSettings from "../harnessSettings.js";
import type * as http from "../http.js";
import type * as invites from "../invites.js";
import type * as jira from "../jira.js";
import type * as migrations from "../migrations.js";
import type * as onboarding from "../onboarding.js";
import type * as runStages from "../runStages.js";
import type * as runTelemetry from "../runTelemetry.js";
import type * as runs from "../runs.js";
import type * as seed from "../seed.js";
import type * as tickets from "../tickets.js";
import type * as users from "../users.js";
import type * as workbench_artifacts from "../workbench/artifacts.js";
import type * as workbench_attachments from "../workbench/attachments.js";
import type * as workbench_turnState from "../workbench/turnState.js";
import type * as workbenchLifecycle from "../workbenchLifecycle.js";
import type * as workbenchLifecycleActions from "../workbenchLifecycleActions.js";
import type * as workbenchRuns from "../workbenchRuns.js";
import type * as workbenchSharing from "../workbenchSharing.js";
import type * as workbenchSharingActions from "../workbenchSharingActions.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  auth: typeof auth;
  authHelpers: typeof authHelpers;
  bootstrapAdmin: typeof bootstrapAdmin;
  codexCredentials: typeof codexCredentials;
  crons: typeof crons;
  databases: typeof databases;
  harbor: typeof harbor;
  harnessSettings: typeof harnessSettings;
  http: typeof http;
  invites: typeof invites;
  jira: typeof jira;
  migrations: typeof migrations;
  onboarding: typeof onboarding;
  runStages: typeof runStages;
  runTelemetry: typeof runTelemetry;
  runs: typeof runs;
  seed: typeof seed;
  tickets: typeof tickets;
  users: typeof users;
  "workbench/artifacts": typeof workbench_artifacts;
  "workbench/attachments": typeof workbench_attachments;
  "workbench/turnState": typeof workbench_turnState;
  workbenchLifecycle: typeof workbenchLifecycle;
  workbenchLifecycleActions: typeof workbenchLifecycleActions;
  workbenchRuns: typeof workbenchRuns;
  workbenchSharing: typeof workbenchSharing;
  workbenchSharingActions: typeof workbenchSharingActions;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("../betterAuth/_generated/component.js").ComponentApi<"betterAuth">;
  migrations: import("@convex-dev/migrations/_generated/component.js").ComponentApi<"migrations">;
};
