CREATE TYPE "public"."gallery_category" AS ENUM('course', 'cpd', 'completion', 'participation', 'webinar', 'training', 'recognition', 'achievement');--> statement-breakpoint
CREATE TYPE "public"."page_orientation" AS ENUM('landscape', 'portrait');--> statement-breakpoint
CREATE TABLE "gallery_template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"category" "gallery_category" NOT NULL,
	"orientation" "page_orientation" NOT NULL,
	"document" jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT NOW() NOT NULL,
	"is_archived" boolean DEFAULT false NOT NULL,
	CONSTRAINT "gallery_template_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE INDEX "gallery_template_category_orientation_idx" ON "gallery_template" USING btree ("category","orientation");