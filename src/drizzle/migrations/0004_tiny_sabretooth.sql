CREATE TYPE "public"."certificate_email_status" AS ENUM('not_sent', 'sent', 'bounced');--> statement-breakpoint
CREATE TYPE "public"."certificate_status" AS ENUM('draft', 'scheduled', 'issued', 'expired');--> statement-breakpoint
CREATE TYPE "public"."issuance_job_status" AS ENUM('queued', 'running', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "public"."issuance_method" AS ENUM('manual', 'spreadsheet');--> statement-breakpoint
CREATE TYPE "public"."issuance_status" AS ENUM('draft', 'scheduled', 'issuing', 'completed', 'failed');--> statement-breakpoint
CREATE TABLE "certificate" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"code" text NOT NULL,
	"recipient_id" uuid NOT NULL,
	"certificate_template_id" uuid NOT NULL,
	"issuance_id" uuid,
	"issuance_row_id" uuid,
	"design_id" uuid NOT NULL,
	"name" text NOT NULL,
	"attributes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"status" "certificate_status" DEFAULT 'issued' NOT NULL,
	"email_status" "certificate_email_status" DEFAULT 'not_sent' NOT NULL,
	"issue_date" date NOT NULL,
	"expiration_date" date,
	"issued_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	CONSTRAINT "certificate_code_unique" UNIQUE("code"),
	CONSTRAINT "certificate_issuance_row_id_unique" UNIQUE("issuance_row_id")
);
--> statement-breakpoint
CREATE TABLE "issuance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_by_id" uuid,
	"certificate_template_id" uuid NOT NULL,
	"design_id" uuid NOT NULL,
	"method" "issuance_method" NOT NULL,
	"status" "issuance_status" DEFAULT 'draft' NOT NULL,
	"has_consent" boolean NOT NULL,
	"issue_date" date,
	"expiration_date" date,
	"send_email" boolean DEFAULT true NOT NULL,
	"issue_idempotency_key" text,
	"design_snapshot" jsonb,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	CONSTRAINT "issuance_issue_idempotency_key_unique" UNIQUE("issue_idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "issuance_column" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issuance_id" uuid NOT NULL,
	"title" text NOT NULL,
	"attribute" text,
	"is_required" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "issuance_job" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issuance_id" uuid NOT NULL,
	"status" "issuance_job_status" DEFAULT 'queued' NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"processed" integer DEFAULT 0 NOT NULL,
	"failed" integer DEFAULT 0 NOT NULL,
	"errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	CONSTRAINT "issuance_job_issuance_id_unique" UNIQUE("issuance_id")
);
--> statement-breakpoint
CREATE TABLE "issuance_row" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issuance_id" uuid NOT NULL,
	"values" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"errors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_valid" boolean DEFAULT false NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipient" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	CONSTRAINT "recipient_workspace_email_unique" UNIQUE("workspace_id","email")
);
--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_recipient_id_recipient_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."recipient"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_certificate_template_id_certificate_template_id_fk" FOREIGN KEY ("certificate_template_id") REFERENCES "public"."certificate_template"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_issuance_id_issuance_id_fk" FOREIGN KEY ("issuance_id") REFERENCES "public"."issuance"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_issuance_row_id_issuance_row_id_fk" FOREIGN KEY ("issuance_row_id") REFERENCES "public"."issuance_row"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_design_id_design_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."design"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issuance" ADD CONSTRAINT "issuance_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issuance" ADD CONSTRAINT "issuance_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issuance" ADD CONSTRAINT "issuance_certificate_template_id_certificate_template_id_fk" FOREIGN KEY ("certificate_template_id") REFERENCES "public"."certificate_template"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issuance" ADD CONSTRAINT "issuance_design_id_design_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."design"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issuance_column" ADD CONSTRAINT "issuance_column_issuance_id_issuance_id_fk" FOREIGN KEY ("issuance_id") REFERENCES "public"."issuance"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issuance_job" ADD CONSTRAINT "issuance_job_issuance_id_issuance_id_fk" FOREIGN KEY ("issuance_id") REFERENCES "public"."issuance"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "issuance_row" ADD CONSTRAINT "issuance_row_issuance_id_issuance_id_fk" FOREIGN KEY ("issuance_id") REFERENCES "public"."issuance"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipient" ADD CONSTRAINT "recipient_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "certificate_workspace_created_at_idx" ON "certificate" USING btree ("workspace_id","created_at","id");--> statement-breakpoint
CREATE INDEX "certificate_workspace_issued_at_idx" ON "certificate" USING btree ("workspace_id","issued_at");--> statement-breakpoint
CREATE INDEX "certificate_recipient_id_idx" ON "certificate" USING btree ("recipient_id");--> statement-breakpoint
CREATE INDEX "certificate_template_id_idx" ON "certificate" USING btree ("certificate_template_id");--> statement-breakpoint
CREATE INDEX "issuance_workspace_created_at_idx" ON "issuance" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE INDEX "issuance_column_issuance_id_idx" ON "issuance_column" USING btree ("issuance_id");--> statement-breakpoint
CREATE INDEX "issuance_row_issuance_position_idx" ON "issuance_row" USING btree ("issuance_id","position");