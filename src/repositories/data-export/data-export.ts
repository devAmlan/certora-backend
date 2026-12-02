import { and, asc, desc, eq, gt, type SQL, sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { dataExport } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

/** Exports stay downloadable this long; an S3 lifecycle rule on `exports/` removes the files. */
export const EXPORT_RETENTION_DAYS = 14;

export type DataExport = typeof dataExport.$inferSelect;
export type DataExportCreateData = typeof dataExport.$inferInsert;

/** One person's exports in one workspace. */
export type DataExportFilters = {
	workspaceId: string;
	userId: string;
	limit: number;
	offset: number;
	sort: "createdAt" | "-createdAt";
};

/** When an export stops being downloadable. */
export function expiresAt(row: Pick<DataExport, "createdAt">): Date {
	return new Date(row.createdAt.getTime() + EXPORT_RETENTION_DAYS * 24 * 60 * 60 * 1000);
}

/** The caller's exports that haven't expired. */
function ownLiveExports(workspaceId: string, userId: string): SQL {
	return and(
		eq(dataExport.workspaceId, workspaceId),
		eq(dataExport.userId, userId),
		gt(dataExport.createdAt, sql`NOW() - make_interval(days => ${EXPORT_RETENTION_DAYS})`),
	) as SQL;
}

export async function create(data: DataExportCreateData, tx: DBOrTX = db): Promise<DataExport> {
	const [row] = await tx.insert(dataExport).values(data).returning();
	if (!row) throw new Error("data_export insert returned no row");
	return row;
}

export async function findAll(
	filters: DataExportFilters,
): Promise<{ data: DataExport[]; total: number }> {
	const where = ownLiveExports(filters.workspaceId, filters.userId);
	const direction = filters.sort === "createdAt" ? asc : desc;
	const [rows, [count]] = await Promise.all([
		db
			.select()
			.from(dataExport)
			.where(where)
			.orderBy(direction(dataExport.createdAt), direction(dataExport.id))
			.limit(filters.limit)
			.offset(filters.offset),
		db.select({ total: sql<number>`COUNT(*)::int` }).from(dataExport).where(where),
	]);
	return { data: rows, total: Number(count?.total ?? 0) };
}

/** One of the caller's unexpired exports, or `null` (someone else's counts as missing). */
export async function findById(
	id: string,
	workspaceId: string,
	userId: string,
): Promise<DataExport | null> {
	const [row] = await db
		.select()
		.from(dataExport)
		.where(and(eq(dataExport.id, id), ownLiveExports(workspaceId, userId)));
	return row ?? null;
}
