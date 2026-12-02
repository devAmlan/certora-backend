import { sql } from "drizzle-orm";
import { index, integer, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { user } from "../_users/user";
import { workspace } from "../workspace/workspace";

export const assetContentType = pgEnum("asset_content_type", [
	"image/png",
	"image/jpeg",
	"image/svg+xml",
]);

/**
 * Images people upload in the design editor (logos, signatures, backgrounds). The file lives in
 * private storage under `storageKey`; designs reference it as `asset:<id>`.
 */
export const workspaceAsset = pgTable(
	"workspace_asset",
	{
		id: uuid("id").primaryKey().defaultRandom(),
		workspaceId: uuid("workspace_id")
			.notNull()
			.references(() => workspace.id, { onDelete: "cascade" }),
		uploadedById: uuid("uploaded_by_id").references(() => user.id, { onDelete: "set null" }),
		/** the original file name, cleaned up; for display only (storage uses `storageKey`) */
		name: text("name").notNull(),
		contentType: assetContentType("content_type").notNull(),
		sizeBytes: integer("size_bytes").notNull(),
		/** intrinsic size in px, for placing it on the page */
		width: integer("width").notNull(),
		height: integer("height").notNull(),
		/** server-generated object key in the assets bucket */
		storageKey: text("storage_key").notNull(),
		createdAt: timestamp("created_at", { withTimezone: true }).default(sql`NOW()`).notNull(),
		/**
		 * removed from the workspace's uploads; the file stays, so designs and certificates that
		 * already use it still render
		 */
		archivedAt: timestamp("archived_at", { withTimezone: true }),
	},
	(t) => [index("workspace_asset_workspace_created_idx").on(t.workspaceId, t.createdAt, t.id)],
);
