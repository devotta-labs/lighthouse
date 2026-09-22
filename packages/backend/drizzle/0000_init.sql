CREATE TABLE "account" (
	"access_token" text,
	"access_token_expires_at" timestamp with time zone,
	"account_id" text NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"id_token" text,
	"password" text,
	"provider_id" text NOT NULL,
	"refresh_token" text,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apikey" (
	"config_id" text DEFAULT 'default' NOT NULL,
	"enabled" boolean DEFAULT true,
	"expires_at" timestamp with time zone,
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"last_refill_at" timestamp with time zone,
	"last_request" timestamp with time zone,
	"metadata" text,
	"name" text,
	"permissions" text,
	"prefix" text,
	"rate_limit_enabled" boolean DEFAULT true,
	"rate_limit_max" integer,
	"rate_limit_time_window" integer,
	"reference_id" text NOT NULL,
	"refill_amount" integer,
	"refill_interval" integer,
	"remaining" integer,
	"request_count" integer DEFAULT 0,
	"start" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "artifacts" (
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"display_name" text NOT NULL,
	"file_name" text NOT NULL,
	"file_type" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"storage_id" uuid NOT NULL,
	"triage_run_id" uuid,
	"workbench_run_id" uuid
);
--> statement-breakpoint
CREATE TABLE "codex_credentials" (
	"auth_json" text NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"leased_by_run_id" uuid,
	"name" text NOT NULL,
	"updated_at" timestamp(3) with time zone NOT NULL,
	CONSTRAINT "codex_credentials_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "databases" (
	"added_by_name" text,
	"added_by_user_id" text NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"dump_url" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "files" (
	"content_type" text NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"data" "bytea" NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"size" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "harness_feedback" (
	"category" text NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"detail" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"stage" text,
	"summary" text NOT NULL,
	"ticket_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "harness_settings" (
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"disabled" boolean NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" text NOT NULL,
	"reason" text,
	"updated_at" timestamp(3) with time zone NOT NULL,
	"updated_by_name" text,
	"updated_by_user_id" text,
	CONSTRAINT "harness_settings_provider_unique" UNIQUE("provider")
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"consumed_at" timestamp(3) with time zone,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"email" text NOT NULL,
	"expires_at" timestamp(3) with time zone NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	CONSTRAINT "invites_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "scheduled_jobs" (
	"args" jsonb NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"run_at" timestamp(3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"expires_at" timestamp with time zone NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"impersonated_by" text,
	"ip_address" text,
	"token" text NOT NULL,
	"user_agent" text,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "tickets" (
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_type" text,
	"jira_key" text NOT NULL,
	"jira_url" text NOT NULL,
	"latest_harness" text,
	"latest_run_id" uuid,
	"participant_user_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"status" text NOT NULL,
	"status_changed_at" timestamp(3) with time zone,
	"status_source" text,
	"summary" text NOT NULL,
	CONSTRAINT "tickets_jira_key_unique" UNIQUE("jira_key")
);
--> statement-breakpoint
CREATE TABLE "triage_runs" (
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"error" text,
	"external_sandbox_name" text,
	"finished_at" timestamp(3) with time zone,
	"harness" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rerun_note" text,
	"result" jsonb,
	"skip_verifier" boolean DEFAULT false NOT NULL,
	"stages" jsonb NOT NULL,
	"started_at" timestamp(3) with time zone,
	"started_by_user_id" text,
	"status" text NOT NULL,
	"ticket_id" uuid NOT NULL,
	"ticket_snapshot" jsonb NOT NULL,
	"verifier_verdict" jsonb,
	"workflow_capability_hash" text,
	"workflow_run_id" text,
	CONSTRAINT "triage_runs_workflow_run_id_unique" UNIQUE("workflow_run_id")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"ban_expires" timestamp with time zone,
	"ban_reason" text,
	"banned" boolean DEFAULT false,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"image" text,
	"name" text NOT NULL,
	"role" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_profiles" (
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"onboarding_completed_at" timestamp(3) with time zone,
	"user_id" text NOT NULL,
	CONSTRAINT "user_profiles_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"expires_at" timestamp with time zone NOT NULL,
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workbench_messages" (
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"index" integer NOT NULL,
	"message" jsonb NOT NULL,
	"run_id" uuid NOT NULL,
	"turn_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workbench_runs" (
	"cleanup_error" text,
	"cleanup_kind" text,
	"cleanup_started_at" timestamp(3) with time zone,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"database_id" uuid,
	"database_name" text,
	"dump_url" text,
	"harness" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"idle_stop_job_id" uuid,
	"last_turn_finished_at" timestamp(3) with time zone,
	"name" text,
	"prompt" text NOT NULL,
	"shared_instances" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_by_name" text,
	"started_by_user_id" text NOT NULL,
	"status" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workbench_turns" (
	"attachments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"error" text,
	"final_response" text,
	"finished_at" timestamp(3) with time zone,
	"has_transcript" boolean DEFAULT false NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"index" integer NOT NULL,
	"prompt" text NOT NULL,
	"resume_from" jsonb,
	"run_id" uuid NOT NULL,
	"started_at" timestamp(3) with time zone NOT NULL,
	"status" text NOT NULL,
	"workflow_capability_hash" text,
	"workflow_capability_token" text,
	"workflow_run_id" text
);
--> statement-breakpoint
CREATE TABLE "workbench_uploads" (
	"consumed_at" timestamp(3) with time zone,
	"content_type" text NOT NULL,
	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
	"file_name" text NOT NULL,
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" text NOT NULL,
	"size" integer NOT NULL,
	"status" text NOT NULL,
	"storage_id" uuid,
	CONSTRAINT "workbench_uploads_storage_id_unique" UNIQUE("storage_id")
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "apikey" ADD CONSTRAINT "apikey_reference_id_user_id_fk" FOREIGN KEY ("reference_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_triage_run_id_triage_runs_id_fk" FOREIGN KEY ("triage_run_id") REFERENCES "public"."triage_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_workbench_run_id_workbench_runs_id_fk" FOREIGN KEY ("workbench_run_id") REFERENCES "public"."workbench_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harness_feedback" ADD CONSTRAINT "harness_feedback_run_id_triage_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."triage_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "harness_feedback" ADD CONSTRAINT "harness_feedback_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "triage_runs" ADD CONSTRAINT "triage_runs_ticket_id_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbench_messages" ADD CONSTRAINT "workbench_messages_run_id_workbench_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."workbench_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbench_messages" ADD CONSTRAINT "workbench_messages_turn_id_workbench_turns_id_fk" FOREIGN KEY ("turn_id") REFERENCES "public"."workbench_turns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbench_runs" ADD CONSTRAINT "workbench_runs_database_id_databases_id_fk" FOREIGN KEY ("database_id") REFERENCES "public"."databases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbench_runs" ADD CONSTRAINT "workbench_runs_idle_stop_job_id_scheduled_jobs_id_fk" FOREIGN KEY ("idle_stop_job_id") REFERENCES "public"."scheduled_jobs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workbench_turns" ADD CONSTRAINT "workbench_turns_run_id_workbench_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."workbench_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "apikey_key_idx" ON "apikey" USING btree ("key");--> statement-breakpoint
CREATE INDEX "apikey_reference_id_idx" ON "apikey" USING btree ("reference_id");--> statement-breakpoint
CREATE INDEX "artifacts_triage_run_id_idx" ON "artifacts" USING btree ("triage_run_id");--> statement-breakpoint
CREATE INDEX "artifacts_workbench_run_id_idx" ON "artifacts" USING btree ("workbench_run_id");--> statement-breakpoint
CREATE INDEX "codex_credentials_leased_by_run_id_idx" ON "codex_credentials" USING btree ("leased_by_run_id");--> statement-breakpoint
CREATE INDEX "harness_feedback_run_id_idx" ON "harness_feedback" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "invites_email_idx" ON "invites" USING btree ("email");--> statement-breakpoint
CREATE INDEX "scheduled_jobs_run_at_idx" ON "scheduled_jobs" USING btree ("run_at");--> statement-breakpoint
CREATE INDEX "session_user_id_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "tickets_status_idx" ON "tickets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "triage_runs_ticket_id_idx" ON "triage_runs" USING btree ("ticket_id","created_at");--> statement-breakpoint
CREATE INDEX "triage_runs_harness_status_idx" ON "triage_runs" USING btree ("harness","status");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "workbench_messages_turn_id_index_idx" ON "workbench_messages" USING btree ("turn_id","index");--> statement-breakpoint
CREATE INDEX "workbench_runs_status_idx" ON "workbench_runs" USING btree ("status","last_turn_finished_at");--> statement-breakpoint
CREATE INDEX "workbench_runs_cleanup_kind_idx" ON "workbench_runs" USING btree ("cleanup_kind","cleanup_started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "workbench_turns_run_id_index_idx" ON "workbench_turns" USING btree ("run_id","index");--> statement-breakpoint
CREATE INDEX "workbench_turns_run_id_status_idx" ON "workbench_turns" USING btree ("run_id","status","index");--> statement-breakpoint
CREATE INDEX "workbench_uploads_owner_status_idx" ON "workbench_uploads" USING btree ("owner_user_id","status");--> statement-breakpoint
CREATE INDEX "workbench_uploads_status_created_at_idx" ON "workbench_uploads" USING btree ("status","created_at");