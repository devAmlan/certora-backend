CREATE TYPE "public"."workspace_activity_type" AS ENUM('issued', 'submitted_for_approval', 'approved', 'rejected', 'resubmitted', 'unapproved', 'deleted');--> statement-breakpoint
CREATE TABLE "workspace_activity" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"actor_id" uuid,
	"type" "workspace_activity_type" NOT NULL,
	"count" integer NOT NULL,
	"issuance_id" uuid,
	"certificate_ids" uuid[] DEFAULT '{}'::uuid[] NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "workspace_activity" ADD CONSTRAINT "workspace_activity_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_activity" ADD CONSTRAINT "workspace_activity_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_activity" ADD CONSTRAINT "workspace_activity_issuance_id_issuance_id_fk" FOREIGN KEY ("issuance_id") REFERENCES "public"."issuance"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workspace_activity_workspace_created_idx" ON "workspace_activity" USING btree ("workspace_id","created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_activity_issuance_type_idx" ON "workspace_activity" USING btree ("issuance_id","type");