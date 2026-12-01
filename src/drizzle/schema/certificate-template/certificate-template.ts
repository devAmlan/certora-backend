import { sql } from "drizzle-orm";
import {
	boolean,
	doublePrecision,
	index,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uniqueIndex,
	uuid,
} from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { workspace } from "../workspace/workspace";

export const certificateTemplateType = pgEnum("certificate_template_type", [
	"achievement",
	"event",
	"certification",
	"conference",
	"course",
	"membership",
	"license",
	"program",
]);

export const certificateTemplateLevel = pgEnum("certificate_template_level", [
	"introductory",
	"foundational",
	"intermediate",
	"advanced",
	"professional",
]);

export const certificateTemplateFormat = pgEnum("certificate_template_format", [
	"online",
	"offline",
	"hybrid",
]);

export const durationUnit = pgEnum("duration_unit", [
	"minutes",
	"hours",
	"days",
	"weeks",
	"months",
	"years",
]);

/** A reusable certificate setup (name, details, designs) that certificates are issued from. */
export const certificateTemplate = pgTable(
	"certificate_template",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		createdById: uuid("created_by_id").references(() => user.id, { onDelete: "set null" }),
		name: text("name").notNull(),
		description: text("description"),
		type: certificateTemplateType("type"),
		level: certificateTemplateLevel("level"),
		format: certificateTemplateFormat("format"),
		/** set together with `durationUnit`, or both null */
		durationValue: doublePrecision("duration_value"),
		durationUnit: durationUnit("duration_unit"),
		skills: text("skills").array().default(sql`'{}'::text[]`).notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		isArchived: boolean("is_archived").default(false).notNull(),
	},
	(t) => [
		index("certificate_template_workspace_created_at_idx").on(t.workspaceId, t.createdAt, t.id),
		// names are unique per workspace, case-insensitively, among templates that aren't archived
		uniqueIndex("certificate_template_workspace_name_unique")
			.on(t.workspaceId, sql`lower(${t.name})`)
			.where(sql`${t.isArchived} = false`),
	],
);
