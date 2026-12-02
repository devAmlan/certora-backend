import { sql } from "drizzle-orm";
import {
	index,
	integer,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { issuance } from "../issuance/issuance";
import { workspace } from "../workspace/workspace";

/** What the team did to certificates; matches the `certificates.changed` event reasons. */
export const workspaceActivityType = pgEnum("workspace_activity_type", [
	"issued",
	"submitted_for_approval",
	"approved",
	"rejected",
	"resubmitted",
	"unapproved",
	"deleted",
]);

/**
 * Append-only log of what people in a workspace did to certificates, for the dashboard's Recent
 * Activity. One row per action; an issuing job keeps one row per issuance (its batches add to
 * `count`). Recipient downloads stay in `certificate_event`.
 */
export const workspaceActivity = pgTable(
	"workspace_activity",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		/** who did it; `null` once they are deleted */
		actorId: uuid("actor_id").references(() => user.id, { onDelete: "set null" }),
		type: workspaceActivityType("type").notNull(),
		/** how many certificates it affected */
		count: integer("count").notNull(),
		/** the issuance whose certificates it covers, for issuing jobs */
		issuanceId: uuid("issuance_id").references(() => issuance.id, { onDelete: "set null" }),
		/** the certificates it covers, for approvals, rejections and resubmissions */
		certificateIds: uuid("certificate_ids").array().default(sql`'{}'::uuid[]`).notNull(),
		/** why they were rejected */
		reason: text("reason"),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [
		index("workspace_activity_workspace_created_idx").on(t.workspaceId, t.createdAt, t.id),
		uniqueIndex("workspace_activity_issuance_type_idx").on(t.issuanceId, t.type),
	],
);
