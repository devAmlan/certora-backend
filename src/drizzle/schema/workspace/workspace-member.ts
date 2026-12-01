import { sql } from "drizzle-orm";
import { index, pgEnum, pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { workspace } from "./workspace";

/** `designer`: view-only for now; its responsibilities are defined later */
export const workspaceRole = pgEnum("workspace_role", ["owner", "admin", "member", "designer"]);

export const workspaceMember = pgTable(
	"workspace_member",
	{
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		role: workspaceRole("role").default("member").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [
		primaryKey({ columns: [t.workspaceId, t.userId] }),
		index("workspace_member_user_id_idx").on(t.userId),
	],
);
