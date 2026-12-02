import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { workspaceAsset } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

export type AssetRow = typeof workspaceAsset.$inferSelect;
export type AssetInsert = typeof workspaceAsset.$inferInsert;

export async function insert(data: AssetInsert, tx: DBOrTX = db): Promise<AssetRow> {
	const [row] = await tx.insert(workspaceAsset).values(data).returning();
	if (!row) throw new Error("Asset insert returned no row");
	return row;
}

/**
 * The workspace's asset, archived or not (designs may still use an archived one); `null` if it
 * doesn't exist or belongs to another workspace.
 */
export async function findById(
	id: string,
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<AssetRow | null> {
	const [row] = await tx
		.select()
		.from(workspaceAsset)
		.where(and(eq(workspaceAsset.id, id), eq(workspaceAsset.workspaceId, workspaceId)));
	return row ?? null;
}

/** The workspace's uploads that aren't archived, newest first. */
export async function findRecent(
	workspaceId: string,
	limit: number,
	tx: DBOrTX = db,
): Promise<AssetRow[]> {
	return tx
		.select()
		.from(workspaceAsset)
		.where(and(eq(workspaceAsset.workspaceId, workspaceId), isNull(workspaceAsset.archivedAt)))
		.orderBy(desc(workspaceAsset.createdAt), desc(workspaceAsset.id))
		.limit(limit);
}

/** Removes an upload from the workspace's list; `false` if there's no such upload (or it's already removed). */
export async function archive(id: string, workspaceId: string, tx: DBOrTX = db): Promise<boolean> {
	const rows = await tx
		.update(workspaceAsset)
		.set({ archivedAt: sql`NOW()` })
		.where(
			and(
				eq(workspaceAsset.id, id),
				eq(workspaceAsset.workspaceId, workspaceId),
				isNull(workspaceAsset.archivedAt),
			),
		)
		.returning({ id: workspaceAsset.id });
	return rows.length > 0;
}
