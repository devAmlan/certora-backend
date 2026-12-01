import { sql } from "drizzle-orm";
import { index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { workspace } from "../workspace/workspace";
import { certificate } from "./certificate";

/** Recipient engagement; more types (viewed, shared) come later. */
export const certificateEventType = pgEnum("certificate_event_type", ["downloaded"]);

/**
 * Append-only log of what recipients do with a certificate on its public page, for the dashboard
 * and analytics. Rows are never edited, so there is no `updatedAt` / `isArchived`.
 */
export const certificateEvent = pgTable(
	"certificate_event",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		certificateId: uuid("certificate_id")
			.notNull()
			.references(() => certificate.id, { onDelete: "cascade" }),
		type: certificateEventType("type").notNull(),
		/** `pdf` / `png` for downloads */
		format: text("format"),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [
		index("certificate_event_workspace_type_created_idx").on(t.workspaceId, t.type, t.createdAt),
		index("certificate_event_certificate_id_idx").on(t.certificateId),
	],
);
