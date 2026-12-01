import {
	and,
	asc,
	desc,
	eq,
	exists,
	gte,
	ilike,
	inArray,
	lt,
	ne,
	notExists,
	type SQL,
	sql,
} from "drizzle-orm";
import { db } from "@/drizzle/db";
import { certificateTemplate, certificateTemplateDesign, design } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";
import { qualified } from "@/libs/utils/sql";

export type CertificateTemplate = typeof certificateTemplate.$inferSelect;
export type CertificateTemplateType = NonNullable<CertificateTemplate["type"]>;
export type CertificateTemplateLevel = NonNullable<CertificateTemplate["level"]>;
export type CertificateTemplateFormat = NonNullable<CertificateTemplate["format"]>;
export type DurationUnit = NonNullable<CertificateTemplate["durationUnit"]>;

export type CertificateTemplateCreateData = {
	workspaceId: string;
	createdById: string;
	name: string;
	description?: string | null;
	type?: CertificateTemplateType | null;
	level?: CertificateTemplateLevel | null;
	format?: CertificateTemplateFormat | null;
	durationValue?: number | null;
	durationUnit?: DurationUnit | null;
	skills?: string[];
};

export type CertificateTemplateUpdateData = Partial<
	Omit<CertificateTemplateCreateData, "workspaceId" | "createdById">
>;

export type CertificateTemplateSort = "createdAt" | "-createdAt" | "name" | "-name";

export type CertificateTemplateFilters = {
	limit: number;
	offset: number;
	sort: CertificateTemplateSort;
	search?: string;
	/** Inclusive lower bound. */
	createdFrom?: Date;
	/** Exclusive upper bound. */
	createdBefore?: Date;
	/** templates using any of these designs */
	designIds?: string[];
	/** templates using none of these designs */
	designIdsNot?: string[];
};

/** A design as shown on a template. */
export type AttachedDesign = { id: string; name: string; thumbnailUrl: string | null };

function escapeLike(value: string): string {
	return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

function activeIn(workspaceId: string): SQL {
	return and(
		eq(certificateTemplate.workspaceId, workspaceId),
		eq(certificateTemplate.isArchived, false),
	) as SQL;
}

/** Templates (the outer row) with an attachment to any of `designIds`. */
function attachedTo(designIds: string[]): SQL {
	return sql`(
		SELECT 1 FROM ${certificateTemplateDesign}
		WHERE ${qualified(certificateTemplateDesign, certificateTemplateDesign.certificateTemplateId)} = ${qualified(certificateTemplate, certificateTemplate.id)}
			AND ${inArray(qualified(certificateTemplateDesign, certificateTemplateDesign.designId), designIds)}
	)`;
}

/** A page of the workspace's templates and the total matching count. */
export async function findAll(
	workspaceId: string,
	filters: CertificateTemplateFilters,
	tx: DBOrTX = db,
): Promise<{ data: CertificateTemplate[]; total: number }> {
	const conditions: SQL[] = [activeIn(workspaceId)];
	if (filters.search)
		conditions.push(ilike(certificateTemplate.name, `%${escapeLike(filters.search)}%`));
	if (filters.createdFrom) conditions.push(gte(certificateTemplate.createdAt, filters.createdFrom));
	if (filters.createdBefore)
		conditions.push(lt(certificateTemplate.createdAt, filters.createdBefore));
	if (filters.designIds?.length) conditions.push(exists(attachedTo(filters.designIds)));
	if (filters.designIdsNot?.length) conditions.push(notExists(attachedTo(filters.designIdsNot)));
	const where = and(...conditions);

	const direction = filters.sort.startsWith("-") ? desc : asc;
	const sortColumn = filters.sort.endsWith("name")
		? sql`lower(${certificateTemplate.name})`
		: certificateTemplate.createdAt;

	const [data, [count]] = await Promise.all([
		tx
			.select()
			.from(certificateTemplate)
			.where(where)
			.orderBy(direction(sortColumn), direction(certificateTemplate.id))
			.limit(filters.limit)
			.offset(filters.offset),
		tx.select({ total: sql<number>`COUNT(*)::int` }).from(certificateTemplate).where(where),
	]);
	return { data, total: Number(count?.total ?? 0) };
}

/** A non-archived template in the workspace, or `null`. */
export async function findById(
	id: string,
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<CertificateTemplate | null> {
	const [row] = await tx
		.select()
		.from(certificateTemplate)
		.where(and(eq(certificateTemplate.id, id), activeIn(workspaceId)));
	return row ?? null;
}

/** Attached designs per template, in display order. */
export async function findDesignsForTemplates(
	templateIds: string[],
	tx: DBOrTX = db,
): Promise<Map<string, AttachedDesign[]>> {
	const result = new Map<string, AttachedDesign[]>(templateIds.map((id) => [id, []]));
	if (templateIds.length === 0) return result;
	const rows = await tx
		.select({
			templateId: certificateTemplateDesign.certificateTemplateId,
			id: design.id,
			name: design.name,
			thumbnailUrl: design.thumbnailUrl,
		})
		.from(certificateTemplateDesign)
		.innerJoin(design, eq(design.id, certificateTemplateDesign.designId))
		.where(
			and(
				inArray(certificateTemplateDesign.certificateTemplateId, templateIds),
				eq(design.isArchived, false),
			),
		)
		.orderBy(asc(certificateTemplateDesign.position));
	for (const { templateId, ...attached } of rows) result.get(templateId)?.push(attached);
	return result;
}

/** Whether another non-archived template in the workspace already uses this name (case-insensitive). */
export async function isNameTaken(
	workspaceId: string,
	name: string,
	excludeId?: string,
	tx: DBOrTX = db,
): Promise<boolean> {
	const conditions: SQL[] = [
		activeIn(workspaceId),
		sql`lower(${certificateTemplate.name}) = lower(${name})`,
	];
	if (excludeId) conditions.push(ne(certificateTemplate.id, excludeId));
	const [row] = await tx
		.select({ id: certificateTemplate.id })
		.from(certificateTemplate)
		.where(and(...conditions))
		.limit(1);
	return row !== undefined;
}

export async function create(
	data: CertificateTemplateCreateData,
	tx: DBOrTX = db,
): Promise<CertificateTemplate> {
	const [row] = await tx.insert(certificateTemplate).values(data).returning();
	if (!row) throw new Error("Failed to create certificate template");
	return row;
}

/** Updates a non-archived template in the workspace; `null` if there is none. */
export async function updateIfExists(
	id: string,
	workspaceId: string,
	data: CertificateTemplateUpdateData,
	tx: DBOrTX = db,
): Promise<CertificateTemplate | null> {
	const [row] = await tx
		.update(certificateTemplate)
		.set({ ...data, updatedAt: sql`NOW()` })
		.where(and(eq(certificateTemplate.id, id), activeIn(workspaceId)))
		.returning();
	return row ?? null;
}

/** Replaces a template's designs with `designIds`, in that order. */
export async function replaceDesigns(
	templateId: string,
	designIds: string[],
	tx: DBOrTX = db,
): Promise<void> {
	await tx
		.delete(certificateTemplateDesign)
		.where(eq(certificateTemplateDesign.certificateTemplateId, templateId));
	if (designIds.length === 0) return;
	await tx.insert(certificateTemplateDesign).values(
		designIds.map((designId, position) => ({
			certificateTemplateId: templateId,
			designId,
			position,
		})),
	);
}

/** Archives (soft-deletes) a template; `null` if there is none. */
export async function archive(
	id: string,
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<CertificateTemplate | null> {
	const [row] = await tx
		.update(certificateTemplate)
		.set({ isArchived: true, updatedAt: sql`NOW()` })
		.where(and(eq(certificateTemplate.id, id), activeIn(workspaceId)))
		.returning();
	return row ?? null;
}

/** Number of non-archived templates in a workspace. */
export async function countForWorkspace(workspaceId: string, tx: DBOrTX = db): Promise<number> {
	const [row] = await tx
		.select({ total: sql<number>`COUNT(*)::int` })
		.from(certificateTemplate)
		.where(activeIn(workspaceId));
	return Number(row?.total ?? 0);
}

/** Names of the non-archived templates that use a design (for "detach it first" messages). */
export async function findTemplateNamesUsingDesign(
	designId: string,
	tx: DBOrTX = db,
): Promise<string[]> {
	const rows = await tx
		.select({ name: certificateTemplate.name })
		.from(certificateTemplateDesign)
		.innerJoin(
			certificateTemplate,
			eq(certificateTemplate.id, certificateTemplateDesign.certificateTemplateId),
		)
		.where(
			and(
				eq(certificateTemplateDesign.designId, designId),
				eq(certificateTemplate.isArchived, false),
			),
		)
		.orderBy(asc(certificateTemplate.name));
	return rows.map((row) => row.name);
}
