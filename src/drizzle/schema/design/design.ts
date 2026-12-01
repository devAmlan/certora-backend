import { sql } from "drizzle-orm";
import { boolean, index, jsonb, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { workspace } from "../workspace/workspace";

export const designKind = pgEnum("design_kind", [
	"badge",
	"certificate",
	"transcript",
	"training_record",
	"assessment",
	"letter",
]);

export const design = pgTable(
	"design",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		/** Creator; private designs are visible only to them. */
		createdById: uuid("created_by_id").references(() => user.id, { onDelete: "set null" }),
		name: text("name").notNull(),
		kind: designKind("kind").notNull(),
		isPrivate: boolean("is_private").default(false).notNull(),
		/** Serialized design document (`schemaVersion`, `page`, `customAttributes`, `elements`). */
		document: jsonb("document").notNull(),
		thumbnailUrl: text("thumbnail_url"),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		isArchived: boolean("is_archived").default(false).notNull(),
	},
	(t) => [
		index("design_workspace_created_at_idx").on(t.workspaceId, t.createdAt, t.id),
		index("design_created_by_id_idx").on(t.createdById),
	],
);
