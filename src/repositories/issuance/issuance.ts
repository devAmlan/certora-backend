import { and, asc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import {
	type IssuanceRowError,
	issuance,
	issuanceColumn,
	issuanceJob,
	issuanceRow,
} from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

export type Issuance = typeof issuance.$inferSelect;
export type IssuanceColumn = typeof issuanceColumn.$inferSelect;
export type IssuanceRow = typeof issuanceRow.$inferSelect;
export type IssuanceJob = typeof issuanceJob.$inferSelect;
export type IssuanceStatus = Issuance["status"];

export type IssuanceCreateData = {
	workspaceId: string;
	createdById: string;
	certificateTemplateId: string;
	designId: string;
	method: Issuance["method"];
	hasConsent: boolean;
};

export type IssuanceUpdateData = Partial<
	Pick<
		Issuance,
		| "status"
		| "issueDate"
		| "expirationDate"
		| "sendEmail"
		| "issueIdempotencyKey"
		| "designSnapshot"
		| "requiresApproval"
	>
>;

export type ColumnCreateData = { title: string; attribute: string | null; isRequired?: boolean };

// ---------- issuance ----------

export async function create(
	data: IssuanceCreateData,
	columns: ColumnCreateData[],
	tx: DBOrTX = db,
): Promise<Issuance> {
	const [row] = await tx.insert(issuance).values(data).returning();
	if (!row) throw new Error("Failed to create issuance");
	if (columns.length > 0) {
		await tx
			.insert(issuanceColumn)
			.values(columns.map((c, position) => ({ ...c, issuanceId: row.id, position })));
	}
	return row;
}

/** A non-archived issuance in the workspace, or `null`. `forUpdate` locks the row for the transaction. */
export async function findById(
	id: string,
	workspaceId: string,
	tx: DBOrTX = db,
	forUpdate = false,
): Promise<Issuance | null> {
	const query = tx
		.select()
		.from(issuance)
		.where(
			and(
				eq(issuance.id, id),
				eq(issuance.workspaceId, workspaceId),
				eq(issuance.isArchived, false),
			),
		);
	const [row] = forUpdate ? await query.for("update") : await query;
	return row ?? null;
}

/** Any issuance by id (no workspace scope); for the background runner. */
export async function findByIdUnscoped(id: string, tx: DBOrTX = db): Promise<Issuance | null> {
	const [row] = await tx.select().from(issuance).where(eq(issuance.id, id));
	return row ?? null;
}

export async function update(
	id: string,
	data: IssuanceUpdateData,
	tx: DBOrTX = db,
): Promise<Issuance | null> {
	const [row] = await tx
		.update(issuance)
		.set({ ...data, updatedAt: sql`NOW()` })
		.where(eq(issuance.id, id))
		.returning();
	return row ?? null;
}

/** Deletes a draft and (by cascade) its columns and rows; nothing else references a draft. */
export async function deleteDraft(
	id: string,
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<boolean> {
	const rows = await tx
		.delete(issuance)
		.where(
			and(eq(issuance.id, id), eq(issuance.workspaceId, workspaceId), eq(issuance.status, "draft")),
		)
		.returning({ id: issuance.id });
	return rows.length > 0;
}

// ---------- columns ----------

export async function listColumns(issuanceId: string, tx: DBOrTX = db): Promise<IssuanceColumn[]> {
	return tx
		.select()
		.from(issuanceColumn)
		.where(eq(issuanceColumn.issuanceId, issuanceId))
		.orderBy(asc(issuanceColumn.position), asc(issuanceColumn.createdAt));
}

export async function addColumn(
	issuanceId: string,
	data: ColumnCreateData,
	tx: DBOrTX = db,
): Promise<IssuanceColumn> {
	const [last] = await tx
		.select({ max: sql<number>`COALESCE(MAX(${issuanceColumn.position}), -1)::int` })
		.from(issuanceColumn)
		.where(eq(issuanceColumn.issuanceId, issuanceId));
	const [row] = await tx
		.insert(issuanceColumn)
		.values({ ...data, issuanceId, position: Number(last?.max ?? -1) + 1 })
		.returning();
	if (!row) throw new Error("Failed to add column");
	return row;
}

export async function updateColumn(
	columnId: string,
	issuanceId: string,
	data: Partial<Pick<IssuanceColumn, "title" | "attribute">>,
	tx: DBOrTX = db,
): Promise<IssuanceColumn | null> {
	const [row] = await tx
		.update(issuanceColumn)
		.set(data)
		.where(and(eq(issuanceColumn.id, columnId), eq(issuanceColumn.issuanceId, issuanceId)))
		.returning();
	return row ?? null;
}

export async function deleteColumn(
	columnId: string,
	issuanceId: string,
	tx: DBOrTX = db,
): Promise<boolean> {
	const rows = await tx
		.delete(issuanceColumn)
		.where(and(eq(issuanceColumn.id, columnId), eq(issuanceColumn.issuanceId, issuanceId)))
		.returning({ id: issuanceColumn.id });
	return rows.length > 0;
}

// ---------- rows ----------

export type RowFilters = { limit: number; offset: number; validity?: "valid" | "invalid" };

export async function listRowsPage(
	issuanceId: string,
	filters: RowFilters,
	tx: DBOrTX = db,
): Promise<{ data: IssuanceRow[]; total: number }> {
	const conditions: SQL[] = [eq(issuanceRow.issuanceId, issuanceId)];
	if (filters.validity) conditions.push(eq(issuanceRow.isValid, filters.validity === "valid"));
	const where = and(...conditions);
	const [data, [count]] = await Promise.all([
		tx
			.select()
			.from(issuanceRow)
			.where(where)
			.orderBy(asc(issuanceRow.position), asc(issuanceRow.id))
			.limit(filters.limit)
			.offset(filters.offset),
		tx.select({ total: sql<number>`COUNT(*)::int` }).from(issuanceRow).where(where),
	]);
	return { data, total: Number(count?.total ?? 0) };
}

export async function listAllRows(issuanceId: string, tx: DBOrTX = db): Promise<IssuanceRow[]> {
	return tx
		.select()
		.from(issuanceRow)
		.where(eq(issuanceRow.issuanceId, issuanceId))
		.orderBy(asc(issuanceRow.position), asc(issuanceRow.id));
}

export async function findRow(
	rowId: string,
	issuanceId: string,
	tx: DBOrTX = db,
): Promise<IssuanceRow | null> {
	const [row] = await tx
		.select()
		.from(issuanceRow)
		.where(and(eq(issuanceRow.id, rowId), eq(issuanceRow.issuanceId, issuanceId)));
	return row ?? null;
}

export async function findRows(rowIds: string[], tx: DBOrTX = db): Promise<IssuanceRow[]> {
	if (rowIds.length === 0) return [];
	return tx.select().from(issuanceRow).where(inArray(issuanceRow.id, rowIds));
}

const INSERT_CHUNK = 1000;

/** Appends rows after the last position, 1000 per insert; returns them in order. */
export async function addRows(
	issuanceId: string,
	values: Record<string, string>[],
	tx: DBOrTX = db,
): Promise<IssuanceRow[]> {
	const [last] = await tx
		.select({ max: sql<number>`COALESCE(MAX(${issuanceRow.position}), -1)::int` })
		.from(issuanceRow)
		.where(eq(issuanceRow.issuanceId, issuanceId));
	const start = Number(last?.max ?? -1) + 1;
	const added: IssuanceRow[] = [];
	for (let offset = 0; offset < values.length; offset += INSERT_CHUNK) {
		const chunk = values.slice(offset, offset + INSERT_CHUNK);
		added.push(
			...(await tx
				.insert(issuanceRow)
				.values(chunk.map((v, i) => ({ issuanceId, values: v, position: start + offset + i })))
				.returning()),
		);
	}
	return added;
}

/** Removes every column and row of an issuance (before replacing them with an import). */
export async function clearColumnsAndRows(issuanceId: string, tx: DBOrTX = db): Promise<void> {
	await tx.delete(issuanceRow).where(eq(issuanceRow.issuanceId, issuanceId));
	await tx.delete(issuanceColumn).where(eq(issuanceColumn.issuanceId, issuanceId));
}

/** Inserts columns at positions 0..n-1, in order. */
export async function addColumns(
	issuanceId: string,
	columns: ColumnCreateData[],
	tx: DBOrTX = db,
): Promise<IssuanceColumn[]> {
	if (columns.length === 0) return [];
	const rows = await tx
		.insert(issuanceColumn)
		.values(columns.map((c, position) => ({ ...c, issuanceId, position })))
		.returning();
	return rows.sort((a, b) => a.position - b.position);
}

export async function updateRowValues(
	rowId: string,
	issuanceId: string,
	values: Record<string, string>,
	tx: DBOrTX = db,
): Promise<IssuanceRow | null> {
	const [row] = await tx
		.update(issuanceRow)
		.set({ values, updatedAt: sql`NOW()` })
		.where(and(eq(issuanceRow.id, rowId), eq(issuanceRow.issuanceId, issuanceId)))
		.returning();
	return row ?? null;
}

const VALIDATION_CHUNK = 500;

/** Writes validation results for many rows, one `UPDATE … FROM (VALUES …)` per 500 rows. */
export async function setRowsValidation(
	updates: { id: string; errors: IssuanceRowError[] }[],
	tx: DBOrTX = db,
): Promise<void> {
	for (let start = 0; start < updates.length; start += VALIDATION_CHUNK) {
		const chunk = updates.slice(start, start + VALIDATION_CHUNK);
		const values = sql.join(
			chunk.map(
				(u) =>
					sql`(${u.id}::uuid, ${JSON.stringify(u.errors)}::jsonb, ${u.errors.length === 0}::boolean)`,
			),
			sql`, `,
		);
		await tx.execute(sql`
			UPDATE ${issuanceRow} AS r
			SET errors = v.errors, is_valid = v.is_valid
			FROM (VALUES ${values}) AS v(id, errors, is_valid)
			WHERE r.id = v.id
		`);
	}
}

export async function deleteRow(
	rowId: string,
	issuanceId: string,
	tx: DBOrTX = db,
): Promise<boolean> {
	const rows = await tx
		.delete(issuanceRow)
		.where(and(eq(issuanceRow.id, rowId), eq(issuanceRow.issuanceId, issuanceId)))
		.returning({ id: issuanceRow.id });
	return rows.length > 0;
}

export async function countRows(
	issuanceId: string,
	tx: DBOrTX = db,
): Promise<{ total: number; valid: number }> {
	const [row] = await tx
		.select({
			total: sql<number>`COUNT(*)::int`,
			valid: sql<number>`COUNT(*) FILTER (WHERE ${issuanceRow.isValid})::int`,
		})
		.from(issuanceRow)
		.where(eq(issuanceRow.issuanceId, issuanceId));
	return { total: Number(row?.total ?? 0), valid: Number(row?.valid ?? 0) };
}

// ---------- job ----------

export async function createJob(
	issuanceId: string,
	total: number,
	tx: DBOrTX = db,
): Promise<IssuanceJob> {
	const [row] = await tx.insert(issuanceJob).values({ issuanceId, total }).returning();
	if (!row) throw new Error("Failed to create issuance job");
	return row;
}

export async function findJobByIssuance(
	issuanceId: string,
	tx: DBOrTX = db,
): Promise<IssuanceJob | null> {
	const [row] = await tx.select().from(issuanceJob).where(eq(issuanceJob.issuanceId, issuanceId));
	return row ?? null;
}

export async function findJob(jobId: string, tx: DBOrTX = db): Promise<IssuanceJob | null> {
	const [row] = await tx.select().from(issuanceJob).where(eq(issuanceJob.id, jobId));
	return row ?? null;
}

export async function updateJob(
	jobId: string,
	data: Partial<
		Pick<
			IssuanceJob,
			"status" | "total" | "processed" | "failed" | "errors" | "startedAt" | "finishedAt"
		>
	>,
	tx: DBOrTX = db,
): Promise<void> {
	await tx
		.update(issuanceJob)
		.set({ ...data, updatedAt: sql`NOW()` })
		.where(eq(issuanceJob.id, jobId));
}

/** Jobs left unfinished (e.g. by a restart), to resume on boot. */
export async function findUnfinishedJobIds(tx: DBOrTX = db): Promise<string[]> {
	const rows = await tx
		.select({ id: issuanceJob.id })
		.from(issuanceJob)
		.where(inArray(issuanceJob.status, ["queued", "running"]));
	return rows.map((row) => row.id);
}
