import { sql } from "drizzle-orm";
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { workspace } from "../workspace/workspace";

export const session = pgTable(
	"session",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		token: text("token").notNull().unique(),
		expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
		ipAddress: text("ip_address"),
		userAgent: text("user_agent"),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		impersonatedBy: uuid("impersonated_by").references(() => user.id, { onDelete: "set null" }),
		activeWorkspaceId: uuid("active_workspace_id").references(() => workspace.id, {
			onDelete: "set null",
		}),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [index("session_user_id_idx").on(t.userId)],
);
