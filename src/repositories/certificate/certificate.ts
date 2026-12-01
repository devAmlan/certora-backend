import { randomInt } from "node:crypto";
import {
	and,
	asc,
	desc,
	eq,
	gte,
	ilike,
	inArray,
	isNotNull,
	lt,
	lte,
	notInArray,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import { db } from "@/drizzle/db";
import { certificate, certificateTemplate, recipient } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

export type CertificateRow = typeof certificate.$inferSelect;
/** `expired` is derived: an issued certificate whose expiration date has passed. */
export type CertificateStatus = CertificateRow["status"];

export type CertificateInsert = {
	workspaceId: string;
	recipientId: string;
	certificateTemplateId: string;
	issuanceId: string;
	issuanceRowId: string;
	designId: string;
	name: string;
	attributes: Record<string, string>;
	issueDate: string;
	expirationDate: string | null;
};

export type CertificateWithRelations = CertificateRow & {
	recipient: { id: string; name: string; email: string };
	certificateTemplate: { id: string; name: string };
};

export type CertificateSort =
	| "createdAt"
	| "-createdAt"
	| "issueDate"
	| "-issueDate"
	| "name"
	| "-name";

export type CertificateFilters = {
	limit: number;
	offset: number;
	sort: CertificateSort;
	search?: string;
	certificateTemplateIds?: string[];
	certificateTemplateIdsNot?: string[];
	statuses?: CertificateStatus[];
	statusesNot?: CertificateStatus[];
	issueDateFrom?: string;
	issueDateTo?: string;
	recipientId?: string;
};

const CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const CODE_LENGTH = 16;
const MAX_CODE_ATTEMPTS = 3;

/** A random 16-character public code (A–Z, 0–9). */
export function generateCode(): string {
	return Array.from(
		{ length: CODE_LENGTH },
		() => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
	).join("");
}

function escapeLike(value: string): string {
	return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** Today (UTC) as a date literal, for deriving `expired`. */
const today = sql`(NOW() AT TIME ZONE 'UTC')::date`;

/** Rows matching a status, treating issued-and-past-expiry as `expired`. */
function hasStatus(status: CertificateStatus): SQL {
	const pastExpiry = and(
		isNotNull(certificate.expirationDate),
		lt(certificate.expirationDate, today),
	) as SQL;
	if (status === "expired") {
		return or(
			eq(certificate.status, "expired"),
			and(eq(certificate.status, "issued"), pastExpiry),
		) as SQL;
	}
	if (status === "issued")
		return and(eq(certificate.status, "issued"), sql`NOT (${pastExpiry})`) as SQL;
	return eq(certificate.status, status);
}

/** The status a client should see (issued certificates past expiry read as `expired`). */
export function effectiveStatus(
	row: Pick<CertificateRow, "status" | "expirationDate">,
	todayIso: string,
): CertificateStatus {
	return row.status === "issued" && row.expirationDate !== null && row.expirationDate < todayIso
		? "expired"
		: row.status;
}

/**
 * Inserts issued certificates, skipping rows that already have one (`issuanceRowId` is unique, so
 * re-running a batch is safe). Rows skipped only because of a code collision get a new code and
 * are retried. Returns how many certificates the given rows now have.
 */
/**
 * Inserts certificates for issuance rows, skipping rows that already have one. With
 * `requiresApproval` they wait for an owner (`pending_approval`) instead of being issued.
 */
export async function insertIssued(
	rows: CertificateInsert[],
	requiresApproval: boolean,
	tx: DBOrTX = db,
): Promise<number> {
	let pending = rows;
	for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS && pending.length > 0; attempt++) {
		await tx
			.insert(certificate)
			.values(
				pending.map((row) => ({
					...row,
					code: generateCode(),
					status: requiresApproval ? ("pending_approval" as const) : ("issued" as const),
					issuedAt: requiresApproval ? null : sql`NOW()`,
				})),
			)
			.onConflictDoNothing();
		const done = await tx
			.select({ issuanceRowId: certificate.issuanceRowId })
			.from(certificate)
			.where(
				inArray(
					certificate.issuanceRowId,
					pending.map((row) => row.issuanceRowId),
				),
			);
		const doneIds = new Set(done.map((row) => row.issuanceRowId));
		pending = pending.filter((row) => !doneIds.has(row.issuanceRowId));
	}
	if (pending.length > 0)
		throw new Error(`Could not generate unique codes for ${pending.length} certificate(s)`);
	return rows.length;
}

/**
 * Certificates that count toward the plan's usage: every certificate created in the workspace since
 * `since`, whatever its status. Pending, rejected and deleted (archived) ones all count, so a
 * certificate counts once, when it is submitted.
 */
export async function countUsedSince(
	workspaceId: string,
	since: Date,
	tx: DBOrTX = db,
): Promise<number> {
	const [row] = await tx
		.select({ total: sql<number>`COUNT(*)::int` })
		.from(certificate)
		.where(and(eq(certificate.workspaceId, workspaceId), gte(certificate.createdAt, since)));
	return Number(row?.total ?? 0);
}

const withRelations = {
	certificate,
	recipient: { id: recipient.id, name: recipient.name, email: recipient.email },
	certificateTemplate: { id: certificateTemplate.id, name: certificateTemplate.name },
};

function toWithRelations(row: {
	certificate: CertificateRow;
	recipient: CertificateWithRelations["recipient"];
	certificateTemplate: CertificateWithRelations["certificateTemplate"];
}): CertificateWithRelations {
	return {
		...row.certificate,
		recipient: row.recipient,
		certificateTemplate: row.certificateTemplate,
	};
}

export async function findAll(
	workspaceId: string,
	filters: CertificateFilters,
	tx: DBOrTX = db,
): Promise<{ data: CertificateWithRelations[]; total: number }> {
	const conditions: SQL[] = [
		eq(certificate.workspaceId, workspaceId),
		eq(certificate.isArchived, false),
	];
	if (filters.search) {
		const like = `%${escapeLike(filters.search)}%`;
		conditions.push(
			or(
				ilike(certificate.name, like),
				ilike(recipient.email, like),
				ilike(certificate.code, like),
			) as SQL,
		);
	}
	if (filters.certificateTemplateIds?.length) {
		conditions.push(inArray(certificate.certificateTemplateId, filters.certificateTemplateIds));
	}
	if (filters.certificateTemplateIdsNot?.length) {
		conditions.push(
			notInArray(certificate.certificateTemplateId, filters.certificateTemplateIdsNot),
		);
	}
	if (filters.statuses?.length) conditions.push(or(...filters.statuses.map(hasStatus)) as SQL);
	for (const status of filters.statusesNot ?? []) conditions.push(sql`NOT (${hasStatus(status)})`);
	if (filters.issueDateFrom) conditions.push(gte(certificate.issueDate, filters.issueDateFrom));
	if (filters.issueDateTo) conditions.push(lte(certificate.issueDate, filters.issueDateTo));
	if (filters.recipientId) conditions.push(eq(certificate.recipientId, filters.recipientId));
	const where = and(...conditions);

	const direction = filters.sort.startsWith("-") ? desc : asc;
	const sortColumn = filters.sort.endsWith("name")
		? sql`lower(${certificate.name})`
		: filters.sort.endsWith("issueDate")
			? certificate.issueDate
			: certificate.createdAt;

	const [rows, [count]] = await Promise.all([
		tx
			.select(withRelations)
			.from(certificate)
			.innerJoin(recipient, eq(recipient.id, certificate.recipientId))
			.innerJoin(certificateTemplate, eq(certificateTemplate.id, certificate.certificateTemplateId))
			.where(where)
			.orderBy(direction(sortColumn), direction(certificate.id))
			.limit(filters.limit)
			.offset(filters.offset),
		tx
			.select({ total: sql<number>`COUNT(*)::int` })
			.from(certificate)
			.innerJoin(recipient, eq(recipient.id, certificate.recipientId))
			.where(where),
	]);
	return { data: rows.map(toWithRelations), total: Number(count?.total ?? 0) };
}

export async function findById(
	id: string,
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<CertificateWithRelations | null> {
	const [row] = await tx
		.select(withRelations)
		.from(certificate)
		.innerJoin(recipient, eq(recipient.id, certificate.recipientId))
		.innerJoin(certificateTemplate, eq(certificateTemplate.id, certificate.certificateTemplateId))
		.where(
			and(
				eq(certificate.id, id),
				eq(certificate.workspaceId, workspaceId),
				eq(certificate.isArchived, false),
			),
		);
	return row ? toWithRelations(row) : null;
}

/** Non-archived certificates in the workspace among `ids`, newest first; unknown ids are skipped. */
export async function findByIds(
	ids: readonly string[],
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<CertificateWithRelations[]> {
	if (ids.length === 0) return [];
	const rows = await tx
		.select(withRelations)
		.from(certificate)
		.innerJoin(recipient, eq(recipient.id, certificate.recipientId))
		.innerJoin(certificateTemplate, eq(certificateTemplate.id, certificate.certificateTemplateId))
		.where(
			and(
				inArray(certificate.id, [...ids]),
				eq(certificate.workspaceId, workspaceId),
				eq(certificate.isArchived, false),
			),
		)
		.orderBy(desc(certificate.createdAt), desc(certificate.id));
	return rows.map(toWithRelations);
}

/**
 * An issued (or expired) certificate by its public code, in any workspace; `null` when unknown,
 * archived, draft or scheduled. For the public verification page only.
 */
export async function findIssuedByCode(
	code: string,
	tx: DBOrTX = db,
): Promise<CertificateWithRelations | null> {
	const [row] = await tx
		.select(withRelations)
		.from(certificate)
		.innerJoin(recipient, eq(recipient.id, certificate.recipientId))
		.innerJoin(certificateTemplate, eq(certificateTemplate.id, certificate.certificateTemplateId))
		.where(
			and(
				eq(certificate.code, code),
				eq(certificate.isArchived, false),
				inArray(certificate.status, ["issued", "expired"]),
			),
		);
	return row ? toWithRelations(row) : null;
}

export type ReviewAction = "approve" | "reject" | "submit";

/** Which status each review action moves certificates from and to. */
const REVIEW_TRANSITIONS: Record<ReviewAction, { from: CertificateStatus; to: CertificateStatus }> =
	{
		approve: { from: "pending_approval", to: "issued" },
		reject: { from: "pending_approval", to: "rejected" },
		submit: { from: "rejected", to: "pending_approval" },
	};

/**
 * Moves certificates through approval: approve (pending → issued, stamps `issuedAt`), reject
 * (pending → rejected, with an optional reason) or submit (rejected → pending again). Only
 * certificates in the right status, in the workspace and not deleted change; returns their ids.
 */
export async function reviewMany(
	ids: readonly string[],
	workspaceId: string,
	action: ReviewAction,
	review: { userId: string; reason?: string | null },
	tx: DBOrTX = db,
): Promise<string[]> {
	if (ids.length === 0) return [];
	const { from, to } = REVIEW_TRANSITIONS[action];
	const rows = await tx
		.update(certificate)
		.set({
			status: to,
			updatedAt: sql`NOW()`,
			...(action === "submit"
				? { rejectionReason: null }
				: { reviewedById: review.userId, reviewedAt: sql`NOW()` }),
			...(action === "approve" ? { issuedAt: sql`NOW()`, rejectionReason: null } : {}),
			...(action === "reject" ? { rejectionReason: review.reason ?? null } : {}),
		})
		.where(
			and(
				inArray(certificate.id, [...ids]),
				eq(certificate.workspaceId, workspaceId),
				eq(certificate.isArchived, false),
				eq(certificate.status, from),
			),
		)
		.returning({ id: certificate.id });
	return rows.map((row) => row.id);
}

/**
 * Archives (soft-deletes) the given certificates in the workspace; ids that are missing, already
 * archived or in another workspace are ignored. Returns how many were archived.
 */
export async function archiveMany(
	ids: readonly string[],
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<number> {
	if (ids.length === 0) return 0;
	const rows = await tx
		.update(certificate)
		.set({ isArchived: true, updatedAt: sql`NOW()` })
		.where(
			and(
				inArray(certificate.id, [...ids]),
				eq(certificate.workspaceId, workspaceId),
				eq(certificate.isArchived, false),
			),
		)
		.returning({ id: certificate.id });
	return rows.length;
}
