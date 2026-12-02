import { sql } from "drizzle-orm";
import {
	boolean,
	foreignKey,
	pgEnum,
	pgTable,
	primaryKey,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { workspace } from "./workspace";
import { workspaceMember, workspaceRole } from "./workspace-member";

/**
 * Permissions the workspace owner can switch on or off, per role and per person. Everything else
 * comes from the static matrix in `libs/rbac`. Add a value here (and its label in
 * `libs/rbac/toggleable.ts`) to make another permission switchable.
 */
export const workspacePermission = pgEnum("workspace_permission", ["certificate.export"]);

/** The owner's setting for a role in one workspace; no row = the matrix default. */
export const workspaceRolePermission = pgTable(
	"workspace_role_permission",
	{
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		/** never `owner`: the owner always has every permission */
		role: workspaceRole("role").notNull(),
		permission: workspacePermission("permission").notNull(),
		allowed: boolean("allowed").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [primaryKey({ columns: [t.workspaceId, t.role, t.permission] })],
);

/** An exception for one person, winning over their role's setting; no row = follow the role. */
export const workspaceMemberPermission = pgTable(
	"workspace_member_permission",
	{
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		permission: workspacePermission("permission").notNull(),
		allowed: boolean("allowed").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [
		primaryKey({ columns: [t.workspaceId, t.userId, t.permission] }),
		// leaving the workspace drops the person's exceptions
		foreignKey({
			name: "workspace_member_permission_member_fk",
			columns: [t.workspaceId, t.userId],
			foreignColumns: [workspaceMember.workspaceId, workspaceMember.userId],
		}).onDelete("cascade"),
	],
);
