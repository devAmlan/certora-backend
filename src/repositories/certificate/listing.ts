import { and, eq, ilike, inArray, notInArray, or, type SQL, sql } from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import { db } from "@/drizzle/db";
import {
	certificate,
	certificateTemplate,
	issuance,
	issuanceColumn,
	issuanceRow,
	recipient,
} from "@/drizzle/schema";
import { RECIPIENT_EMAIL, RECIPIENT_NAME } from "@/libs/issuance/attributes";
import type { DBOrTX } from "@/libs/types/db-types";
import {
	type CertificateFilters,
	type CertificateWithRelations,
	certificateConditions,
	escapeLike,
	findByIds,
} from "./certificate";

/** A recipient of a draft issuance: not a certificate yet, shown in the list as a draft. */
export type DraftRecipient = {
	/** the issuance row */
	id: string;
	issuanceId: string;
	name: string;
	email: string;
	certificateTemplate: { id: string; name: string };
	designId: string;
	issueDate: string | null;
	expirationDate: string | null;
	createdAt: Date;
	updatedAt: Date;
};

export type ListingItem =
	| { kind: "certificate"; certificate: CertificateWithRelations }
	| { kind: "draft"; draft: DraftRecipient };

/** The row's value for the column mapped to `placeholder` ('' when none). */
function draftValue(placeholder: string): SQL<string> {
	return sql<string>`COALESCE((
		SELECT ${issuanceRow.values} ->> ${issuanceColumn.id}::text FROM ${issuanceColumn}
		WHERE ${issuanceColumn.issuanceId} = ${issuanceRow.issuanceId}
			AND ${issuanceColumn.attribute} = ${placeholder}
		ORDER BY ${issuanceColumn.position} LIMIT 1
	), '')`;
}

const draftName = draftValue(RECIPIENT_NAME);
const draftEmail = draftValue(RECIPIENT_EMAIL);

/**
 * Draft recipients show unless the filters rule them out: a status filter without `draft`, an
 * issue-date range (drafts have no issue date yet) or one recipient's certificates.
 */
function includesDrafts(filters: CertificateFilters): boolean {
	if (filters.statuses?.length && !filters.statuses.includes("draft")) return false;
	if (filters.statusesNot?.includes("draft")) return false;
	// drafts have no attribute values until they're issued
	const hasAttributeFilter =
		Object.keys(filters.attributes ?? {}).length > 0 ||
		Object.keys(filters.attributesNot ?? {}).length > 0;
	return (
		!filters.issueDateFrom && !filters.issueDateTo && !filters.recipientId && !hasAttributeFilter
	);
}

/** WHERE conditions for draft recipients matching the search and template filters. */
function draftConditions(workspaceId: string, filters: CertificateFilters): SQL[] {
	const conditions: SQL[] = [
		eq(issuance.workspaceId, workspaceId),
		eq(issuance.status, "draft"),
		eq(issuance.isArchived, false),
		// blank rows added but never filled in aren't recipients yet
		sql`(${draftName} <> '' OR ${draftEmail} <> '')`,
	];
	if (filters.search) {
		const like = `%${escapeLike(filters.search)}%`;
		conditions.push(or(ilike(draftName, like), ilike(draftEmail, like)) as SQL);
	}
	if (filters.certificateTemplateIds?.length) {
		conditions.push(inArray(issuance.certificateTemplateId, filters.certificateTemplateIds));
	}
	if (filters.certificateTemplateIdsNot?.length) {
		conditions.push(notInArray(issuance.certificateTemplateId, filters.certificateTemplateIdsNot));
	}
	return conditions;
}

async function findDraftRecipients(ids: readonly string[], tx: DBOrTX): Promise<DraftRecipient[]> {
	if (ids.length === 0) return [];
	return tx
		.select({
			id: issuanceRow.id,
			issuanceId: issuance.id,
			name: draftName,
			email: draftEmail,
			certificateTemplate: { id: certificateTemplate.id, name: certificateTemplate.name },
			designId: issuance.designId,
			issueDate: issuance.issueDate,
			expirationDate: issuance.expirationDate,
			createdAt: issuanceRow.createdAt,
			updatedAt: issuanceRow.updatedAt,
		})
		.from(issuanceRow)
		.innerJoin(issuance, eq(issuance.id, issuanceRow.issuanceId))
		.innerJoin(certificateTemplate, eq(certificateTemplate.id, issuance.certificateTemplateId))
		.where(inArray(issuanceRow.id, [...ids]));
}

/**
 * The certificate list with draft recipients mixed in (`status: draft`): one query over both, so
 * search, template filters, sort and pages work across them. Drafts sort by when they were added
 * and have no issue date (last when sorting by it).
 */
export async function findAllWithDrafts(
	workspaceId: string,
	filters: CertificateFilters,
	tx: DBOrTX = db,
): Promise<{ data: ListingItem[]; total: number }> {
	const certificates = tx
		.select({
			kind: sql<"certificate" | "draft">`'certificate'`.as("kind"),
			id: certificate.id,
			sortName: sql<string>`lower(${certificate.name})`.as("sort_name"),
			issueDate: sql<string | null>`${certificate.issueDate}`.as("issue_date"),
			createdAt: sql<string>`${certificate.createdAt}`.as("created_at"),
		})
		.from(certificate)
		.innerJoin(recipient, eq(recipient.id, certificate.recipientId))
		.where(and(...certificateConditions(workspaceId, filters)));
	const drafts = tx
		.select({
			kind: sql<"certificate" | "draft">`'draft'`.as("kind"),
			id: issuanceRow.id,
			sortName: sql<string>`lower(${draftName})`.as("sort_name"),
			issueDate: sql<string | null>`NULL::date`.as("issue_date"),
			createdAt: sql<string>`${issuanceRow.createdAt}`.as("created_at"),
		})
		.from(issuanceRow)
		.innerJoin(issuance, eq(issuance.id, issuanceRow.issuanceId))
		.where(and(...draftConditions(workspaceId, filters)));

	const listing = (includesDrafts(filters) ? unionAll(certificates, drafts) : certificates).as(
		"listing",
	);

	const isDesc = filters.sort.startsWith("-");
	const direction = sql.raw(isDesc ? "DESC" : "ASC");
	const sortColumn = filters.sort.endsWith("name")
		? listing.sortName
		: filters.sort.endsWith("issueDate")
			? listing.issueDate
			: listing.createdAt;

	const [page, [count]] = await Promise.all([
		tx
			.select({ kind: listing.kind, id: listing.id })
			.from(listing)
			.orderBy(sql`${sortColumn} ${direction} NULLS LAST`, sql`${listing.id} ${direction}`)
			.limit(filters.limit)
			.offset(filters.offset),
		tx.select({ total: sql<number>`COUNT(*)::int` }).from(listing),
	]);

	const certificateIds = page.filter((r) => r.kind === "certificate").map((r) => r.id);
	const draftIds = page.filter((r) => r.kind === "draft").map((r) => r.id);
	const [certificateRows, draftRows] = await Promise.all([
		findByIds(certificateIds, workspaceId, tx),
		findDraftRecipients(draftIds, tx),
	]);
	const certificatesById = new Map(certificateRows.map((row) => [row.id, row]));
	const draftsById = new Map(draftRows.map((row) => [row.id, row]));

	const data = page.flatMap((row): ListingItem[] => {
		if (row.kind === "draft") {
			const draft = draftsById.get(row.id);
			return draft ? [{ kind: "draft", draft }] : [];
		}
		const found = certificatesById.get(row.id);
		return found ? [{ kind: "certificate", certificate: found }] : [];
	});
	return { data, total: Number(count?.total ?? 0) };
}
