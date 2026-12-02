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
import { z } from "zod";
import { db } from "@/drizzle/db";
import { certificate, certificateTemplate, design, issuance, recipient } from "@/drizzle/schema";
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
	/** who issued it: the creator of its issuance (null once either is deleted) */
	createdById: string | null;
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
	/** custom attribute placeholder → values: the certificate's value is one of them */
	attributes?: Record<string, string[]>;
	/** custom attribute placeholder → values: the certificate's value is none of them (or unset) */
	attributesNot?: Record<string, string[]>;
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

export function escapeLike(value: string): string {
	return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/** Today (UTC) as a date literal, for deriving `expired`. */
const today = sql`(NOW() AT TIME ZONE 'UTC')::date`;

/** Rows matching a status, treating issued-and-past-expiry as `expired`. */
export function hasStatus(status: CertificateStatus): SQL {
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

/** the user who created the certificate's issuance, i.e. who issued it */
const creatorId = sql<string | null>`(
	SELECT ${issuance.createdById} FROM ${issuance} WHERE ${issuance.id} = ${certificate.issuanceId}
)`;

const withRelations = {
	certificate,
	recipient: { id: recipient.id, name: recipient.name, email: recipient.email },
	certificateTemplate: { id: certificateTemplate.id, name: certificateTemplate.name },
	createdById: creatorId,
};

function toWithRelations(row: {
	certificate: CertificateRow;
	recipient: CertificateWithRelations["recipient"];
	certificateTemplate: CertificateWithRelations["certificateTemplate"];
	createdById: string | null;
}): CertificateWithRelations {
	return {
		...row.certificate,
		recipient: row.recipient,
		certificateTemplate: row.certificateTemplate,
		createdById: row.createdById,
	};
}

/** WHERE conditions for live certificates matching `filters` (joins `recipient` for search). */
export function certificateConditions(workspaceId: string, filters: CertificateFilters): SQL[] {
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
	for (const [placeholder, values] of Object.entries(filters.attributes ?? {})) {
		conditions.push(inArray(sql`${certificate.attributes} ->> ${placeholder}`, values));
	}
	for (const [placeholder, values] of Object.entries(filters.attributesNot ?? {})) {
		const value = sql`${certificate.attributes} ->> ${placeholder}`;
		conditions.push(or(sql`${value} IS NULL`, notInArray(value, values)) as SQL);
	}
	return conditions;
}

export async function findAll(
	workspaceId: string,
	filters: CertificateFilters,
	tx: DBOrTX = db,
): Promise<{ data: CertificateWithRelations[]; total: number }> {
	const conditions = certificateConditions(workspaceId, filters);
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

export type ReviewAction = "approve" | "reject" | "submit" | "unapprove";

/** Which statuses each review action moves certificates from, and to. */
const REVIEW_TRANSITIONS: Record<
	ReviewAction,
	{ from: readonly CertificateStatus[]; to: CertificateStatus }
> = {
	// an owner can also approve a certificate they rejected earlier
	approve: { from: ["pending_approval", "rejected"], to: "issued" },
	// rejecting an issued certificate takes its verification page offline
	reject: { from: ["pending_approval", "issued"], to: "rejected" },
	submit: { from: ["rejected"], to: "pending_approval" },
	// undoes an approval: back to waiting, no longer public
	unapprove: { from: ["issued"], to: "pending_approval" },
};

/**
 * Moves certificates through approval: approve (pending or rejected → issued; a certificate that
 * was issued before keeps its issue date), reject (pending or issued → rejected, with an optional
 * reason), submit (rejected → pending again) or unapprove (issued → pending, clearing the issue
 * date). Only certificates in the right status, in the workspace and not deleted change; returns
 * their ids.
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
			...(action === "approve"
				? { issuedAt: sql`COALESCE(${certificate.issuedAt}, NOW())`, rejectionReason: null }
				: {}),
			...(action === "reject" ? { rejectionReason: review.reason ?? null } : {}),
			...(action === "unapprove" ? { issuedAt: null } : {}),
		})
		.where(
			and(
				inArray(certificate.id, [...ids]),
				eq(certificate.workspaceId, workspaceId),
				eq(certificate.isArchived, false),
				inArray(certificate.status, [...from]),
			),
		)
		.returning({ id: certificate.id });
	return rows.map((row) => row.id);
}

/**
 * Archives (soft-deletes) the given certificates in the workspace; ids that are missing, already
 * archived or in another workspace are ignored. Returns how many were archived.
 */
/**
 * Who may delete which certificates: owners any; everyone else only the ones they created that
 * aren't live (issued and unexpired). Draft, scheduled, waiting, rejected and expired ones can go.
 */
export type DeleteScope = { kind: "all" } | { kind: "own-unissued"; userId: string };

function deletableBy(scope: DeleteScope): SQL | undefined {
	if (scope.kind === "all") return undefined;
	return and(sql`${creatorId} = ${scope.userId}`, sql`NOT (${hasStatus("issued")})`) as SQL;
}

export async function archiveMany(
	ids: readonly string[],
	workspaceId: string,
	tx: DBOrTX = db,
	scope: DeleteScope = { kind: "all" },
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
				deletableBy(scope),
			),
		)
		.returning({ id: certificate.id });
	return rows.length;
}

/** Archives every live certificate of these recipients; returns how many were archived. */
export async function archiveByRecipients(
	recipientIds: readonly string[],
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<number> {
	if (recipientIds.length === 0) return 0;
	const rows = await tx
		.update(certificate)
		.set({ isArchived: true, updatedAt: sql`NOW()` })
		.where(
			and(
				inArray(certificate.recipientId, [...recipientIds]),
				eq(certificate.workspaceId, workspaceId),
				eq(certificate.isArchived, false),
			),
		)
		.returning({ id: certificate.id });
	return rows.length;
}

/** the most values listed per attribute; the filter offers the most used */
const MAX_ATTRIBUTE_VALUES = 100;

export type AttributeValues = {
	placeholder: string;
	label: string;
	type: "text" | "date" | "email";
	/** distinct values, most used first */
	values: string[];
};

/** the part of a stored design document read here (validated: documents are JSON) */
const DesignAttributesSchema = z.array(
	z.object({
		placeholder: z.string(),
		label: z.string(),
		type: z.enum(["text", "date", "email"]).catch("text"),
	}),
);

/** `[custom.college_name]` → "College Name", for attributes no design labels anymore */
function labelFromPlaceholder(placeholder: string): string {
	const key = placeholder.replace(/^\[custom\./, "").replace(/\]$/, "");
	return key
		.split("_")
		.map((word) => word.charAt(0).toUpperCase() + word.slice(1))
		.join(" ");
}

/**
 * The custom attributes the workspace's certificates have values for, each with its distinct
 * values (most used first), labelled as the workspace's designs name them.
 */
export async function findAttributeValues(
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<AttributeValues[]> {
	const [valueRows, designRows] = await Promise.all([
		tx.execute<{ key: string; value: string; uses: number }>(sql`
			SELECT kv.key, kv.value, COUNT(*)::int AS uses
			FROM ${certificate}, jsonb_each_text(${certificate.attributes}) AS kv
			WHERE ${certificate.workspaceId} = ${workspaceId}
				AND ${certificate.isArchived} = false
				AND btrim(kv.value) <> ''
			GROUP BY kv.key, kv.value
			ORDER BY kv.key, uses DESC, kv.value`),
		tx
			.select({ attributes: sql<unknown>`${design.document} -> 'customAttributes'` })
			.from(design)
			.where(eq(design.workspaceId, workspaceId))
			.orderBy(desc(design.updatedAt)),
	]);

	// the most recently edited design's label wins
	const defined = new Map<string, { label: string; type: AttributeValues["type"] }>();
	for (const row of designRows) {
		const parsed = DesignAttributesSchema.safeParse(row.attributes);
		for (const attr of parsed.success ? parsed.data : []) {
			if (!defined.has(attr.placeholder)) {
				defined.set(attr.placeholder, { label: attr.label, type: attr.type });
			}
		}
	}

	const byKey = new Map<string, AttributeValues>();
	for (const { key, value } of valueRows.rows) {
		let entry = byKey.get(key);
		if (!entry) {
			const meta = defined.get(key);
			entry = {
				placeholder: key,
				label: meta?.label ?? labelFromPlaceholder(key),
				type: meta?.type ?? "text",
				values: [],
			};
			byKey.set(key, entry);
		}
		if (entry.values.length < MAX_ATTRIBUTE_VALUES) entry.values.push(value);
	}
	return [...byKey.values()].sort((a, b) => a.label.localeCompare(b.label));
}
