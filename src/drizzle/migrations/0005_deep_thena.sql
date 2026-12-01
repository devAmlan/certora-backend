ALTER TYPE "public"."certificate_status" ADD VALUE 'pending_approval' BEFORE 'issued';--> statement-breakpoint
ALTER TYPE "public"."certificate_status" ADD VALUE 'rejected' BEFORE 'issued';--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "reviewed_by_id" uuid;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "certificate" ADD COLUMN "rejection_reason" text;--> statement-breakpoint
ALTER TABLE "issuance" ADD COLUMN "requires_approval" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "certificate" ADD CONSTRAINT "certificate_reviewed_by_id_user_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "certificate_workspace_status_idx" ON "certificate" USING btree ("workspace_id","status");