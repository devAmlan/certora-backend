import { sql } from "drizzle-orm";
import { index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { workspace } from "../workspace/workspace";

/** What was exported; only certificates for now. */
export const dataExportResource = pgEnum("data_export_resource", ["certificates"]);

export const dataExportFormat = pgEnum("data_export_format", ["csv", "json", "pdf", "png"]);

/**
 * A file someone exported, kept in S3 so it can be downloaded again from Export History.
 * Rows are never edited; files expire after the retention window (see the exports repository),
 * so there is no `updatedAt` / `isArchived`.
 */
export const dataExport = pgTable(
	"data_export",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		/** who exported it; Export History shows each person their own exports */
		userId: uuid("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		resource: dataExportResource("resource").notNull(),
		format: dataExportFormat("format").notNull(),
		fileName: text("file_name").notNull(),
		contentType: text("content_type").notNull(),
		sizeBytes: integer("size_bytes").notNull(),
		/** rows (CSV / JSON) or files (ZIP) in the export */
		itemCount: integer("item_count").notNull(),
		/** private S3 key; never served publicly */
		storageKey: text("storage_key").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
	},
	(t) => [index("data_export_workspace_user_created_idx").on(t.workspaceId, t.userId, t.createdAt)],
);
