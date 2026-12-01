import { sql } from "drizzle-orm";
import {
	boolean,
	date,
	index,
	integer,
	jsonb,
	pgEnum,
	pgTable,
	text,
	timestamp,
	uuid,
} from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { certificateTemplate } from "../certificate-template/certificate-template";
import { design } from "../design/design";
import { workspace } from "../workspace/workspace";

export const issuanceMethod = pgEnum("issuance_method", ["manual", "spreadsheet"]);
export const issuanceStatus = pgEnum("issuance_status", [
	"draft",
	"scheduled",
	"issuing",
	"completed",
	"failed",
]);
export const issuanceJobStatus = pgEnum("issuance_job_status", [
	"queued",
	"running",
	"succeeded",
	"failed",
]);

/** A batch of certificates being prepared (draft) and then issued from one template and design. */
export const issuance = pgTable(
	"issuance",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		createdById: uuid("created_by_id").references(() => user.id, { onDelete: "set null" }),
		certificateTemplateId: uuid("certificate_template_id")
			.notNull()
			.references(() => certificateTemplate.id, { onDelete: "no action" }),
		designId: uuid("design_id")
			.notNull()
			.references(() => design.id, { onDelete: "no action" }),
		method: issuanceMethod("method").notNull(),
		status: issuanceStatus("status").default("draft").notNull(),
		hasConsent: boolean("has_consent").notNull(),
		issueDate: date("issue_date"),
		expirationDate: date("expiration_date"),
		sendEmail: boolean("send_email").default(true).notNull(),
		/** set when issued by a non-owner: its certificates wait for an owner's approval */
		requiresApproval: boolean("requires_approval").default(false).notNull(),
		/** the `Idempotency-Key` that issued this batch; repeating it returns the same job */
		issueIdempotencyKey: text("issue_idempotency_key").unique(),
		/** the design document frozen at issue time: later design edits never change issued certificates */
		designSnapshot: jsonb("design_snapshot"),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		isArchived: boolean("is_archived").default(false).notNull(),
	},
	(t) => [index("issuance_workspace_created_at_idx").on(t.workspaceId, t.createdAt)],
);

/** A column of the recipients table, mapped to an attribute (`null` = skipped). */
export const issuanceColumn = pgTable(
	"issuance_column",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		issuanceId: uuid("issuance_id")
			.notNull()
			.references(() => issuance.id, { onDelete: "cascade" }),
		title: text("title").notNull(),
		attribute: text("attribute"),
		isRequired: boolean("is_required").default(false).notNull(),
		position: integer("position").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [index("issuance_column_issuance_id_idx").on(t.issuanceId)],
);

export type IssuanceRowError = { attribute: string; message: string };

/** One recipient in an issuance: values keyed by attribute placeholder, plus validation results. */
export const issuanceRow = pgTable(
	"issuance_row",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		issuanceId: uuid("issuance_id")
			.notNull()
			.references(() => issuance.id, { onDelete: "cascade" }),
		values: jsonb("values").$type<Record<string, string>>().default({}).notNull(),
		errors: jsonb("errors").$type<IssuanceRowError[]>().default([]).notNull(),
		isValid: boolean("is_valid").default(false).notNull(),
		position: integer("position").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [index("issuance_row_issuance_position_idx").on(t.issuanceId, t.position)],
);

/** Progress of issuing one issuance's valid rows. */
export const issuanceJob = pgTable("issuance_job", {
	id: uuid("id").primaryKey().defaultRandom(),
	issuanceId: uuid("issuance_id")
		.notNull()
		.unique()
		.references(() => issuance.id, { onDelete: "cascade" }),
	status: issuanceJobStatus("status").default("queued").notNull(),
	total: integer("total").default(0).notNull(),
	processed: integer("processed").default(0).notNull(),
	failed: integer("failed").default(0).notNull(),
	errors: jsonb("errors").$type<string[]>().default([]).notNull(),
	startedAt: timestamp("started_at", { withTimezone: true }),
	finishedAt: timestamp("finished_at", { withTimezone: true }),
	createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
});
