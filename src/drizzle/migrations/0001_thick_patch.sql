CREATE TYPE "public"."design_kind" AS ENUM('badge', 'certificate', 'transcript', 'training_record', 'assessment', 'letter');--> statement-breakpoint
CREATE TABLE "design" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"created_by_id" uuid,
	"name" text NOT NULL,
	"kind" "design_kind" NOT NULL,
	"is_private" boolean DEFAULT false NOT NULL,
	"document" jsonb NOT NULL,
	"thumbnail_url" text,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "design" ADD CONSTRAINT "design_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "design" ADD CONSTRAINT "design_created_by_id_user_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "design_workspace_created_at_idx" ON "design" USING btree ("workspace_id","created_at","id");--> statement-breakpoint
CREATE INDEX "design_created_by_id_idx" ON "design" USING btree ("created_by_id");