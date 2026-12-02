CREATE TYPE "public"."workspace_permission" AS ENUM('certificate.export');--> statement-breakpoint
CREATE TABLE "workspace_member_permission" (
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"permission" "workspace_permission" NOT NULL,
	"allowed" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	CONSTRAINT "workspace_member_permission_workspace_id_user_id_permission_pk" PRIMARY KEY("workspace_id","user_id","permission")
);
--> statement-breakpoint
CREATE TABLE "workspace_role_permission" (
	"workspace_id" uuid NOT NULL,
	"role" "workspace_role" NOT NULL,
	"permission" "workspace_permission" NOT NULL,
	"allowed" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	CONSTRAINT "workspace_role_permission_workspace_id_role_permission_pk" PRIMARY KEY("workspace_id","role","permission")
);
--> statement-breakpoint
ALTER TABLE "workspace_member_permission" ADD CONSTRAINT "workspace_member_permission_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_member_permission" ADD CONSTRAINT "workspace_member_permission_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_member_permission" ADD CONSTRAINT "workspace_member_permission_member_fk" FOREIGN KEY ("workspace_id","user_id") REFERENCES "public"."workspace_member"("workspace_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workspace_role_permission" ADD CONSTRAINT "workspace_role_permission_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspace"("id") ON DELETE cascade ON UPDATE no action;