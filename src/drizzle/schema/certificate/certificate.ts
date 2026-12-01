import { sql } from "drizzle-orm";
import {
	boolean,
	date,
	index,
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
import { issuance, issuanceRow } from "../issuance/issuance";
import { recipient } from "../recipient/recipient";
import { workspace } from "../workspace/workspace";

/** `pending_approval`: issued by an admin or member, waiting for an owner; `rejected`: the owner
 * turned it down (it can be sent for approval again). Neither is public or emailed. */
export const certificateStatus = pgEnum("certificate_status", [
	"draft",
	"scheduled",
	"pending_approval",
	"rejected",
	"issued",
	"expired",
]);
/** References from certificates to designs, templates and recipients block deletion ('no action'):
 * issued certificates are permanent records. Deleting a whole workspace still removes everything. */
export const certificateEmailStatus = pgEnum("certificate_email_status", [
	"not_sent",
	"sent",
	"bounced",
]);

/** An issued (or pending) certificate for one recipient. */
export const certificate = pgTable(
	"certificate",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		/** public 16-character code (A–Z, 0–9) used in verification URLs; immutable */
		code: text("code").notNull().unique(),
		recipientId: uuid("recipient_id")
			.notNull()
			.references(() => recipient.id, { onDelete: "no action" }),
		certificateTemplateId: uuid("certificate_template_id")
			.notNull()
			.references(() => certificateTemplate.id, { onDelete: "no action" }),
		issuanceId: uuid("issuance_id").references(() => issuance.id, { onDelete: "set null" }),
		/** one certificate per issuance row: re-running a job never issues twice */
		issuanceRowId: uuid("issuance_row_id")
			.unique()
			.references(() => issuanceRow.id, { onDelete: "set null" }),
		designId: uuid("design_id")
			.notNull()
			.references(() => design.id, { onDelete: "no action" }),
		/** recipient name as printed; fixed at issuance */
		name: text("name").notNull(),
		/** values for the design's custom attributes */
		attributes: jsonb("attributes").$type<Record<string, string>>().default({}).notNull(),
		status: certificateStatus("status").default("issued").notNull(),
		emailStatus: certificateEmailStatus("email_status").default("not_sent").notNull(),
		issueDate: date("issue_date").notNull(),
		expirationDate: date("expiration_date"),
		issuedAt: timestamp("issued_at", { withTimezone: true }),
		/** the owner who last approved or rejected it */
		reviewedById: uuid("reviewed_by_id").references(() => user.id, { onDelete: "set null" }),
		reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
		/** why the owner rejected it (shown to the team) */
		rejectionReason: text("rejection_reason"),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		updatedAt: timestamp("updated_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		isArchived: boolean("is_archived").default(false).notNull(),
	},
	(t) => [
		index("certificate_workspace_created_at_idx").on(t.workspaceId, t.createdAt, t.id),
		index("certificate_workspace_issued_at_idx").on(t.workspaceId, t.issuedAt),
		index("certificate_recipient_id_idx").on(t.recipientId),
		index("certificate_template_id_idx").on(t.certificateTemplateId),
		index("certificate_workspace_status_idx").on(t.workspaceId, t.status),
	],
);
