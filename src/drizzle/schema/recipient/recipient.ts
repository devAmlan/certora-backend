import { sql } from "drizzle-orm";
import { boolean, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { workspace } from "../workspace/workspace";

/** A person certificates are issued to, identified by email within a workspace. */
export const recipient = pgTable(
	"recipient",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		/** always stored lowercased */
		email: text("email").notNull(),
		name: text("name").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		isArchived: boolean("is_archived").default(false).notNull(),
	},
	(t) => [unique("recipient_workspace_email_unique").on(t.workspaceId, t.email)],
);
