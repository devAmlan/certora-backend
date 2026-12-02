CREATE TABLE "activity_seen" (
	"user_id" uuid NOT NULL,
	"workspace_id" uuid NOT NULL,
	"seen_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	CONSTRAINT "activity_seen_user_id_workspace_id_pk" PRIMARY KEY("user_id","workspace_id")
);
--> statement-breakpoint
ALTER TABLE "activity_seen" ADD CONSTRAINT "activity_seen_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_seen" ADD CONSTRAINT "activity_seen_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;