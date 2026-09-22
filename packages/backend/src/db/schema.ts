import { sql } from "drizzle-orm";
import {
  boolean,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import type { ResumeSessionState } from "../resume-state";
import type { JobArgs } from "../scheduler";
import type {
  RunResult,
  RunStages,
  SharedInstance,
  StoredVerifierVerdict,
  TicketSnapshot,
  TurnAttachment,
} from "../schemas";
import {
  EXECUTION_HARNESS_PROVIDERS,
  HARNESS_FEEDBACK_CATEGORIES,
  RUN_STATUSES,
  STATUS_SOURCES,
  TICKET_STATUSES,
  TRIAGE_STAGES,
  WORKBENCH_CLEANUP_KINDS,
  WORKBENCH_RUN_STATUSES,
  WORKBENCH_TURN_STATUSES,
  WORKBENCH_UPLOAD_STATUSES,
} from "../schemas";

const timestampMs = customType<{ data: number; driverData: Date | string }>({
  dataType: () => "timestamp(3) with time zone",
  fromDriver: (value) => new Date(value).getTime(),
  toDriver: (value) => new Date(value).toISOString(),
});

const bytea = customType<{ data: Buffer; driverData: Buffer | Uint8Array }>({
  dataType: () => "bytea",
  fromDriver: (value) => Buffer.from(value),
});

const id = () => uuid("id").primaryKey().defaultRandom();

const createdAt = () =>
  timestampMs("created_at")
    .notNull()
    .default(sql`now()`);

const authTimestamps = {
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const user = pgTable("user", {
  banExpires: timestamp("ban_expires", { withTimezone: true }),
  banReason: text("ban_reason"),
  banned: boolean("banned").default(false),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  id: text("id").primaryKey(),
  image: text("image"),
  name: text("name").notNull(),
  role: text("role"),
  ...authTimestamps,
});

export const session = pgTable(
  "session",
  {
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    id: text("id").primaryKey(),
    impersonatedBy: text("impersonated_by"),
    ipAddress: text("ip_address"),
    token: text("token").notNull().unique(),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...authTimestamps,
  },
  (table) => [index("session_user_id_idx").on(table.userId)]
);

export const account = pgTable(
  "account",
  {
    accessToken: text("access_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    accountId: text("account_id").notNull(),
    id: text("id").primaryKey(),
    idToken: text("id_token"),
    password: text("password"),
    providerId: text("provider_id").notNull(),
    refreshToken: text("refresh_token"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ...authTimestamps,
  },
  (table) => [index("account_user_id_idx").on(table.userId)]
);

export const verification = pgTable(
  "verification",
  {
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    ...authTimestamps,
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
);

export const apikey = pgTable(
  "apikey",
  {
    configId: text("config_id").notNull().default("default"),
    enabled: boolean("enabled").default(true),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    lastRefillAt: timestamp("last_refill_at", { withTimezone: true }),
    lastRequest: timestamp("last_request", { withTimezone: true }),
    metadata: text("metadata"),
    name: text("name"),
    permissions: text("permissions"),
    prefix: text("prefix"),
    rateLimitEnabled: boolean("rate_limit_enabled").default(true),
    rateLimitMax: integer("rate_limit_max"),
    rateLimitTimeWindow: integer("rate_limit_time_window"),
    referenceId: text("reference_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    refillAmount: integer("refill_amount"),
    refillInterval: integer("refill_interval"),
    remaining: integer("remaining"),
    requestCount: integer("request_count").default(0),
    start: text("start"),
    ...authTimestamps,
  },
  (table) => [
    index("apikey_key_idx").on(table.key),
    index("apikey_reference_id_idx").on(table.referenceId),
  ]
);

export const files = pgTable("files", {
  contentType: text("content_type").notNull(),
  createdAt: createdAt(),
  data: bytea("data").notNull(),
  id: id(),
  size: integer("size").notNull(),
});

export const scheduledJobs = pgTable(
  "scheduled_jobs",
  {
    args: jsonb("args").$type<JobArgs>().notNull(),
    createdAt: createdAt(),
    id: id(),
    name: text("name").notNull(),
    runAt: timestampMs("run_at").notNull(),
  },
  (table) => [index("scheduled_jobs_run_at_idx").on(table.runAt)]
);

export const userProfiles = pgTable("user_profiles", {
  createdAt: createdAt(),
  id: id(),
  onboardingCompletedAt: timestampMs("onboarding_completed_at"),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
});

export const invites = pgTable(
  "invites",
  {
    consumedAt: timestampMs("consumed_at"),
    createdAt: createdAt(),
    email: text("email").notNull(),
    expiresAt: timestampMs("expires_at").notNull(),
    id: id(),
    token: text("token").notNull().unique(),
  },
  (table) => [index("invites_email_idx").on(table.email)]
);

export const databases = pgTable("databases", {
  addedByName: text("added_by_name"),
  addedByUserId: text("added_by_user_id").notNull(),
  createdAt: createdAt(),
  dumpUrl: text("dump_url").notNull(),
  id: id(),
  name: text("name").notNull(),
});

export const harnessSettings = pgTable("harness_settings", {
  createdAt: createdAt(),
  disabled: boolean("disabled").notNull(),
  id: id(),
  provider: text("provider", { enum: EXECUTION_HARNESS_PROVIDERS })
    .notNull()
    .unique(),
  reason: text("reason"),
  updatedAt: timestampMs("updated_at").notNull(),
  updatedByName: text("updated_by_name"),
  updatedByUserId: text("updated_by_user_id"),
});

export const codexCredentials = pgTable(
  "codex_credentials",
  {
    authJson: text("auth_json").notNull(),
    createdAt: createdAt(),
    id: id(),
    leasedByRunId: uuid("leased_by_run_id"),
    name: text("name").notNull().unique(),
    updatedAt: timestampMs("updated_at").notNull(),
  },
  (table) => [
    index("codex_credentials_leased_by_run_id_idx").on(table.leasedByRunId),
  ]
);

export const tickets = pgTable(
  "tickets",
  {
    createdAt: createdAt(),
    id: id(),
    issueType: text("issue_type"),
    jiraKey: text("jira_key").notNull().unique(),
    jiraUrl: text("jira_url").notNull(),
    latestHarness: text("latest_harness", {
      enum: EXECUTION_HARNESS_PROVIDERS,
    }),
    latestRunId: uuid("latest_run_id"),
    participantUserIds: text("participant_user_ids")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: text("status", { enum: TICKET_STATUSES }).notNull(),
    statusChangedAt: timestampMs("status_changed_at"),
    statusSource: text("status_source", { enum: STATUS_SOURCES }),
    summary: text("summary").notNull(),
  },
  (table) => [index("tickets_status_idx").on(table.status)]
);

export const triageRuns = pgTable(
  "triage_runs",
  {
    createdAt: createdAt(),
    error: text("error"),
    externalSandboxName: text("external_sandbox_name"),
    finishedAt: timestampMs("finished_at"),
    harness: text("harness", { enum: EXECUTION_HARNESS_PROVIDERS }).notNull(),
    id: id(),
    rerunNote: text("rerun_note"),
    result: jsonb("result").$type<RunResult>(),
    skipVerifier: boolean("skip_verifier").notNull().default(false),
    stages: jsonb("stages").$type<RunStages>().notNull(),
    startedAt: timestampMs("started_at"),
    startedByUserId: text("started_by_user_id"),
    status: text("status", { enum: RUN_STATUSES }).notNull(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    ticketSnapshot: jsonb("ticket_snapshot").$type<TicketSnapshot>().notNull(),
    verifierVerdict: jsonb("verifier_verdict").$type<StoredVerifierVerdict>(),
    workflowCapabilityHash: text("workflow_capability_hash"),
    workflowRunId: text("workflow_run_id").unique(),
  },
  (table) => [
    index("triage_runs_ticket_id_idx").on(table.ticketId, table.createdAt),
    index("triage_runs_harness_status_idx").on(table.harness, table.status),
  ]
);

export const harnessFeedback = pgTable(
  "harness_feedback",
  {
    category: text("category", { enum: HARNESS_FEEDBACK_CATEGORIES }).notNull(),
    createdAt: createdAt(),
    detail: text("detail").notNull(),
    id: id(),
    runId: uuid("run_id")
      .notNull()
      .references(() => triageRuns.id, { onDelete: "cascade" }),
    stage: text("stage", { enum: TRIAGE_STAGES }),
    summary: text("summary").notNull(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
  },
  (table) => [index("harness_feedback_run_id_idx").on(table.runId)]
);

export const workbenchRuns = pgTable(
  "workbench_runs",
  {
    cleanupError: text("cleanup_error"),
    cleanupKind: text("cleanup_kind", { enum: WORKBENCH_CLEANUP_KINDS }),
    cleanupStartedAt: timestampMs("cleanup_started_at"),
    createdAt: createdAt(),
    databaseId: uuid("database_id").references(() => databases.id, {
      onDelete: "set null",
    }),
    databaseName: text("database_name"),
    dumpUrl: text("dump_url"),
    harness: text("harness", { enum: EXECUTION_HARNESS_PROVIDERS }).notNull(),
    id: id(),
    idleStopJobId: uuid("idle_stop_job_id").references(() => scheduledJobs.id, {
      onDelete: "set null",
    }),
    lastTurnFinishedAt: timestampMs("last_turn_finished_at"),
    name: text("name"),
    prompt: text("prompt").notNull(),
    sharedInstances: jsonb("shared_instances")
      .$type<SharedInstance[]>()
      .notNull()
      .default([]),
    startedByName: text("started_by_name"),
    startedByUserId: text("started_by_user_id").notNull(),
    status: text("status", { enum: WORKBENCH_RUN_STATUSES }).notNull(),
  },
  (table) => [
    index("workbench_runs_status_idx").on(
      table.status,
      table.lastTurnFinishedAt
    ),
    index("workbench_runs_cleanup_kind_idx").on(
      table.cleanupKind,
      table.cleanupStartedAt
    ),
  ]
);

export const workbenchTurns = pgTable(
  "workbench_turns",
  {
    attachments: jsonb("attachments")
      .$type<TurnAttachment[]>()
      .notNull()
      .default([]),
    createdAt: createdAt(),
    error: text("error"),
    finalResponse: text("final_response"),
    finishedAt: timestampMs("finished_at"),
    hasTranscript: boolean("has_transcript").notNull().default(false),
    id: id(),
    index: integer("index").notNull(),
    prompt: text("prompt").notNull(),
    resumeFrom: jsonb("resume_from").$type<ResumeSessionState>(),
    runId: uuid("run_id")
      .notNull()
      .references(() => workbenchRuns.id, { onDelete: "cascade" }),
    startedAt: timestampMs("started_at").notNull(),
    status: text("status", { enum: WORKBENCH_TURN_STATUSES }).notNull(),
    workflowCapabilityHash: text("workflow_capability_hash"),
    workflowCapabilityToken: text("workflow_capability_token"),
    workflowRunId: text("workflow_run_id"),
  },
  (table) => [
    uniqueIndex("workbench_turns_run_id_index_idx").on(
      table.runId,
      table.index
    ),
    index("workbench_turns_run_id_status_idx").on(
      table.runId,
      table.status,
      table.index
    ),
  ]
);

export const workbenchMessages = pgTable(
  "workbench_messages",
  {
    createdAt: createdAt(),
    id: id(),
    index: integer("index").notNull(),
    message: jsonb("message").$type<unknown>().notNull(),
    runId: uuid("run_id")
      .notNull()
      .references(() => workbenchRuns.id, { onDelete: "cascade" }),
    turnId: uuid("turn_id")
      .notNull()
      .references(() => workbenchTurns.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("workbench_messages_turn_id_index_idx").on(table.turnId, table.index),
  ]
);

export const workbenchUploads = pgTable(
  "workbench_uploads",
  {
    consumedAt: timestampMs("consumed_at"),
    contentType: text("content_type").notNull(),
    createdAt: createdAt(),
    fileName: text("file_name").notNull(),
    id: id(),
    ownerUserId: text("owner_user_id").notNull(),
    size: integer("size").notNull(),
    status: text("status", { enum: WORKBENCH_UPLOAD_STATUSES }).notNull(),
    storageId: uuid("storage_id").unique(),
  },
  (table) => [
    index("workbench_uploads_owner_status_idx").on(
      table.ownerUserId,
      table.status
    ),
    index("workbench_uploads_status_created_at_idx").on(
      table.status,
      table.createdAt
    ),
  ]
);

export const artifacts = pgTable(
  "artifacts",
  {
    createdAt: createdAt(),
    displayName: text("display_name").notNull(),
    fileName: text("file_name").notNull(),
    fileType: text("file_type").notNull(),
    id: id(),
    storageId: uuid("storage_id").notNull(),
    triageRunId: uuid("triage_run_id").references(() => triageRuns.id, {
      onDelete: "cascade",
    }),
    workbenchRunId: uuid("workbench_run_id").references(
      () => workbenchRuns.id,
      { onDelete: "cascade" }
    ),
  },
  (table) => [
    index("artifacts_triage_run_id_idx").on(table.triageRunId),
    index("artifacts_workbench_run_id_idx").on(table.workbenchRunId),
  ]
);

export type Ticket = typeof tickets.$inferSelect;

export type TriageRun = typeof triageRuns.$inferSelect;

export type HarnessFeedback = typeof harnessFeedback.$inferSelect;

export type Artifact = typeof artifacts.$inferSelect;

export type Database = typeof databases.$inferSelect;

export type WorkbenchRun = typeof workbenchRuns.$inferSelect;

export type WorkbenchTurn = typeof workbenchTurns.$inferSelect;

export type WorkbenchUpload = typeof workbenchUploads.$inferSelect;

export type CodexCredential = typeof codexCredentials.$inferSelect;

export type Invite = typeof invites.$inferSelect;

export type HarnessSetting = typeof harnessSettings.$inferSelect;

export type AuthUser = typeof user.$inferSelect;
