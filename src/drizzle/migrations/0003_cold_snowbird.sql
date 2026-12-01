CREATE TYPE "public"."certificate_template_format" AS ENUM('online', 'offline', 'hybrid');--> statement-breakpoint
CREATE TYPE "public"."certificate_template_level" AS ENUM('introductory', 'foundational', 'intermediate', 'advanced', 'professional');--> statement-breakpoint
CREATE TYPE "public"."certificate_template_type" AS ENUM('achievement', 'event', 'certification', 'conference', 'course', 'membership', 'license', 'program');--> statement-breakpoint
CREATE TYPE "public"."duration_unit" AS ENUM('minutes', 'hours', 'days', 'weeks', 'months', 'years');--> statement-breakpoint
CREATE TABLE "certificate_template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_by_id" uuid,
	"name" text NOT NULL,
	"description" text,
	"type" "certificate_template_type",
	"level" "certificate_template_level",
	"format" "certificate_template_format",
	"duration_value" double precision,
	"duration_unit" "duration_unit",
	"skills" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "certificate_template_design" (
	"certificate_template_id" uuid NOT NULL,
	"design_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	CONSTRAINT "certificate_template_design_certificate_template_id_design_id_pk" PRIMARY KEY("certificate_template_id","design_id")
);
--> statement-breakpoint
ALTER TABLE "certificate_template" ADD CONSTRAINT "certificate_template_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_template" ADD CONSTRAINT "certificate_template_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_template_design" ADD CONSTRAINT "certificate_template_design_certificate_template_id_certificate_template_id_fk" FOREIGN KEY ("certificate_template_id") REFERENCES "public"."certificate_template"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_template_design" ADD CONSTRAINT "certificate_template_design_design_id_design_id_fk" FOREIGN KEY ("design_id") REFERENCES "public"."design"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "certificate_template_workspace_created_at_idx" ON "certificate_template" USING btree ("workspace_id","created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "certificate_template_workspace_name_unique" ON "certificate_template" USING btree ("workspace_id",lower("name")) WHERE "certificate_template"."is_archived" = false;--> statement-breakpoint
CREATE INDEX "certificate_template_design_design_id_idx" ON "certificate_template_design" USING btree ("design_id");