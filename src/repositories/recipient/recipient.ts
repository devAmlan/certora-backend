import {
	and,
	asc,
	desc,
	eq,
	gte,
	ilike,
	inArray,
	lt,
	lte,
	notInArray,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import { db } from "@/drizzle/db";
import { certificate, recipient } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";
import { type CertificateStatus, hasStatus } from "@/repositories/certificate";

export type Recipient = typeof recipient.$inferSelect;

/** A recipient with their live (non-deleted) certificate stats. */
export type RecipientWithStats = Recipient & {
	certificateCount: number;
	lastCertifiedAt: Date | null;
};

export type RecipientSort =
	| "createdAt"
	| "-createdAt"
	| "name"
	| "-name"
	| "lastCertifiedAt"
	| "-lastCertifiedAt";

export type RecipientFilters = {
	limit: number;
	offset: number;
	sort: RecipientSort;
	search?: string;
	/** recipient added on/after `createdFrom` and before `createdBefore` */
	createdFrom?: Date;
	createdBefore?: Date;
	/** keep recipients with at least one live certificate matching all of these */
	certificateTemplateIds?: string[];
	certificateTemplateIdsNot?: string[];
	statuses?: CertificateStatus[];
	statusesNot?: CertificateStatus[];
	issueDateFrom?: string;
	issueDateTo?: string;
};

export type RecipientUpdateData = { name: string };

function escapeLike(value: string): string {
	return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

const liveCertificateOf = sql`${certificate.recipientId} = ${recipient.id} AND ${certificate.isArchived} = false`;

const withStats = {
	recipient,
	certificateCount: sql<number>`(SELECT COUNT(*)::int FROM ${certificate} WHERE ${liveCertificateOf})`,
	lastCertifiedAt: sql<Date | null>`(SELECT MAX(${certificate.issuedAt}) FROM ${certificate} WHERE ${liveCertificateOf})`,
};

function toWithStats(row: {
	recipient: Recipient;
	certificateCount: number;
	lastCertifiedAt: Date | string | null;
}): RecipientWithStats {
	return {
		...row.recipient,
		certificateCount: Number(row.certificateCount),
		// raw subquery values come back as strings
		lastCertifiedAt: row.lastCertifiedAt === null ? null : new Date(row.lastCertifiedAt),
	};
}

/**
 * Recipients for these emails (lowercased) in the workspace, creating missing ones and restoring
 * deleted ones. Existing recipients keep their name. Returns email → recipient id.
 */
export async function upsertByEmail(
	workspaceId: string,
	people: { email: string; name: string }[],
	tx: DBOrTX = db,
): Promise<Map<string, string>> {
	if (people.length === 0) return new Map();
	const byEmail = new Map(people.map((p) => [p.email.trim().toLowerCase(), p.name.trim()]));
	await tx
		.insert(recipient)
		.values([...byEmail].map(([email, name]) => ({ workspaceId, email, name })))
		.onConflictDoUpdate({
			target: [recipient.workspaceId, recipient.email],
			set: { isArchived: false, updatedAt: sql`NOW()` },
			setWhere: eq(recipient.isArchived, true),
		});
	const rows = await tx
		.select({ id: recipient.id, email: recipient.email })
		.from(recipient)
		.where(
			and(eq(recipient.workspaceId, workspaceId), inArray(recipient.email, [...byEmail.keys()])),
		);
	return new Map(rows.map((row) => [row.email, row.id]));
}

export async function findAll(
	workspaceId: string,
	filters: RecipientFilters,
	tx: DBOrTX = db,
): Promise<{ data: RecipientWithStats[]; total: number }> {
	const conditions: SQL[] = [
		eq(recipient.workspaceId, workspaceId),
		eq(recipient.isArchived, false),
	];
	if (filters.search) {
		const like = `%${escapeLike(filters.search)}%`;
		conditions.push(or(ilike(recipient.name, like), ilike(recipient.email, like)) as SQL);
	}
	if (filters.createdFrom) conditions.push(gte(recipient.createdAt, filters.createdFrom));
	if (filters.createdBefore) conditions.push(lt(recipient.createdAt, filters.createdBefore));
	const certificateConditions: SQL[] = [];
	if (filters.certificateTemplateIds?.length) {
		certificateConditions.push(
			inArray(certificate.certificateTemplateId, filters.certificateTemplateIds),
		);
	}
	if (filters.certificateTemplateIdsNot?.length) {
		certificateConditions.push(
			notInArray(certificate.certificateTemplateId, filters.certificateTemplateIdsNot),
		);
	}
	if (filters.statuses?.length)
		certificateConditions.push(or(...filters.statuses.map(hasStatus)) as SQL);
	for (const status of filters.statusesNot ?? []) {
		certificateConditions.push(sql`NOT (${hasStatus(status)})`);
	}
	if (filters.issueDateFrom)
		certificateConditions.push(gte(certificate.issueDate, filters.issueDateFrom));
	if (filters.issueDateTo)
		certificateConditions.push(lte(certificate.issueDate, filters.issueDateTo));
	if (certificateConditions.length > 0) {
		conditions.push(
			sql`EXISTS (SELECT 1 FROM ${certificate} WHERE ${liveCertificateOf} AND ${and(...certificateConditions)})`,
		);
	}
	const where = and(...conditions);

	const direction = filters.sort.startsWith("-") ? desc : asc;
	const sortColumn = filters.sort.endsWith("name")
		? sql`lower(${recipient.name})`
		: filters.sort.endsWith("lastCertifiedAt")
			? sql`(SELECT MAX(${certificate.issuedAt}) FROM ${certificate} WHERE ${liveCertificateOf}) ${filters.sort.startsWith("-") ? sql`DESC NULLS LAST` : sql`ASC NULLS FIRST`}`
			: recipient.createdAt;
	const orderBy = filters.sort.endsWith("lastCertifiedAt")
		? [sortColumn, direction(recipient.id)]
		: [direction(sortColumn), direction(recipient.id)];

	const [rows, [count]] = await Promise.all([
		tx
			.select(withStats)
			.from(recipient)
			.where(where)
			.orderBy(...orderBy)
			.limit(filters.limit)
			.offset(filters.offset),
		tx.select({ total: sql<number>`COUNT(*)::int` }).from(recipient).where(where),
	]);
	return { data: rows.map(toWithStats), total: Number(count?.total ?? 0) };
}

/** A live recipient in the workspace, or `null`. */
export async function findById(
	id: string,
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<RecipientWithStats | null> {
	const [row] = await tx
		.select(withStats)
		.from(recipient)
		.where(
			and(
				eq(recipient.id, id),
				eq(recipient.workspaceId, workspaceId),
				eq(recipient.isArchived, false),
			),
		);
	return row ? toWithStats(row) : null;
}

/** Renames a live recipient; `null` if it doesn't exist in the workspace. */
export async function updateIfExists(
	id: string,
	workspaceId: string,
	data: RecipientUpdateData,
	tx: DBOrTX = db,
): Promise<RecipientWithStats | null> {
	const [row] = await tx
		.update(recipient)
		.set({ name: data.name, updatedAt: sql`NOW()` })
		.where(
			and(
				eq(recipient.id, id),
				eq(recipient.workspaceId, workspaceId),
				eq(recipient.isArchived, false),
			),
		)
		.returning({ id: recipient.id });
	return row ? findById(row.id, workspaceId, tx) : null;
}

/** Archives live recipients among `ids`; returns the archived ids (unknown ids are skipped). */
export async function archiveMany(
	ids: readonly string[],
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<string[]> {
	if (ids.length === 0) return [];
	const rows = await tx
		.update(recipient)
		.set({ isArchived: true, updatedAt: sql`NOW()` })
		.where(
			and(
				inArray(recipient.id, [...ids]),
				eq(recipient.workspaceId, workspaceId),
				eq(recipient.isArchived, false),
			),
		)
		.returning({ id: recipient.id });
	return rows.map((row) => row.id);
}
