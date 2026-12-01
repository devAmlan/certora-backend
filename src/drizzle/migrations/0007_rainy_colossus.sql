CREATE TYPE "public"."certificate_event_type" AS ENUM('downloaded');--> statement-breakpoint
CREATE TABLE "certificate_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"certificate_id" uuid NOT NULL,
	"type" "certificate_event_type" NOT NULL,
	"format" text,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "certificate_event" ADD CONSTRAINT "certificate_event_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "certificate_event" ADD CONSTRAINT "certificate_event_certificate_id_certificate_id_fk" FOREIGN KEY ("certificate_id") REFERENCES "public"."certificate"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "certificate_event_workspace_type_created_idx" ON "certificate_event" USING btree ("workspace_id","type","created_at");--> statement-breakpoint
CREATE INDEX "certificate_event_certificate_id_idx" ON "certificate_event" USING btree ("certificate_id");