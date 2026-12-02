import { sql } from "drizzle-orm";
import { pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { workspace } from "../workspace/workspace";

/**
 * When each person last opened the workspace's activity (the notification centre): newer
 * activity by someone else counts as unread for them.
 */
export const activitySeen = pgTable(
	"activity_seen",
	{
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		seenAt: timestamp("seen_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [primaryKey({ columns: [t.userId, t.workspaceId] })],
);
