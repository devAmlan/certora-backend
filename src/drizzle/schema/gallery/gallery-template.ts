import { sql } from "drizzle-orm";
import {
	boolean,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";

export const galleryCategory = pgEnum("gallery_category", [
	"course",
	"cpd",
	"completion",
	"participation",
	"webinar",
	"training",
	"recognition",
	"achievement",
]);

export const pageOrientation = pgEnum("page_orientation", ["landscape", "portrait"]);

/** Ready-made designs users can start from. Global content: not scoped to a workspace. */
export const galleryTemplate = pgTable(
	"gallery_template",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		/** Stable key the seed script upserts on. */
		slug: text("slug").notNull().unique(),
		name: text("name").notNull(),
		category: galleryCategory("category").notNull(),
		orientation: pageOrientation("orientation").notNull(),
		/** A design document (same shape as `design.document`). */
		document: jsonb("document").notNull(),
		sortOrder: integer("sort_order").default(0).notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		isArchived: boolean("is_archived").default(false).notNull(),
	},
	(t) => [index("gallery_template_category_orientation_idx").on(t.category, t.orientation)],
);
