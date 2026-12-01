import {
	and,
	asc,
	desc,
	eq,
	getTableColumns,
	gte,
	ilike,
	inArray,
	lt,
	notInArray,
	or,
	type SQL,
	sql,
} from "drizzle-orm";
import { db } from "@/drizzle/db";
import { certificateTemplate, certificateTemplateDesign, design } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";
import { qualified } from "@/libs/utils/sql";

export type DesignKind = (typeof design.$inferSelect)["kind"];
export type Design = typeof design.$inferSelect;

export type DesignCreateData = {
	workspaceId: string;
	createdById: string;
	name: string;
	kind: DesignKind;
	document: unknown;
	isPrivate?: boolean;
	thumbnailUrl?: string | null;
};

export type DesignUpdateData = Partial<
	Pick<DesignCreateData, "name" | "kind" | "document" | "isPrivate">
>;

/**
 * Who is asking: scopes every read/write to the workspace. Other members' private designs are
 * hidden unless `canViewPrivate` (owners and admins, from the RBAC matrix).
 */
export type DesignViewer = { workspaceId: string; userId: string; canViewPrivate: boolean };

export type DesignSort = "createdAt" | "-createdAt" | "name" | "-name";

export type DesignFilters = {
	limit: number;
	offset: number;
	sort: DesignSort;
	search?: string;
	kinds?: DesignKind[];
	kindsNot?: DesignKind[];
	/** Inclusive lower bound. */
	createdFrom?: Date;
	/** Exclusive upper bound. */
	createdBefore?: Date;
	usedInTemplate?: boolean;
};

/** Page settings stored in `document.page`. */
export type DesignPage = { size: "a4" | "letter"; orientation: "landscape" | "portrait" };

/** List columns: everything except the (large) document, plus its page settings. */
/** Non-archived certificate templates using the design in the current row. */
const usedInTemplateCount = sql<number>`(
	SELECT COUNT(*)::int FROM ${certificateTemplateDesign}
	JOIN ${certificateTemplate}
		ON ${qualified(certificateTemplate, certificateTemplate.id)} = ${qualified(certificateTemplateDesign, certificateTemplateDesign.certificateTemplateId)}
	WHERE ${qualified(certificateTemplateDesign, certificateTemplateDesign.designId)} = ${qualified(design, design.id)}
		AND ${qualified(certificateTemplate, certificateTemplate.isArchived)} = false
)`;

const summaryColumns = {
	id: design.id,
	name: design.name,
	kind: design.kind,
	isPrivate: design.isPrivate,
	thumbnailUrl: design.thumbnailUrl,
	page: sql<DesignPage>`${design.document} -> 'page'`,
	usedInTemplateCount,
	createdAt: design.createdAt,
	updatedAt: design.updatedAt,
};

export type DesignSummary = Pick<
	Design,
	"id" | "name" | "kind" | "isPrivate" | "thumbnailUrl" | "createdAt" | "updatedAt"
> & { page: DesignPage; usedInTemplateCount: number };

/** A design with its document and how many templates use it. */
export type DesignWithUsage = Design & { usedInTemplateCount: number };

/** Non-archived designs in the viewer's workspace that the viewer may see. */
function visibleTo(viewer: DesignViewer): SQL {
	const scope = and(
		eq(design.workspaceId, viewer.workspaceId),
		eq(design.isArchived, false),
	) as SQL;
	if (viewer.canViewPrivate) return scope;
	return and(scope, or(eq(design.isPrivate, false), eq(design.createdById, viewer.userId))) as SQL;
}

function escapeLike(value: string): string {
	return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export async function create(data: DesignCreateData, tx: DBOrTX = db): Promise<Design> {
	const [row] = await tx.insert(design).values(data).returning();
	if (!row) throw new Error("Failed to create design");
	return row;
}

/** One design visible to the viewer, or `null` (missing, archived, other workspace, or someone else's private design). */
export async function findById(
	id: string,
	viewer: DesignViewer,
	tx: DBOrTX = db,
): Promise<DesignWithUsage | null> {
	const [row] = await tx
		.select({ ...getTableColumns(design), usedInTemplateCount })
		.from(design)
		.where(and(eq(design.id, id), visibleTo(viewer)));
	return row ?? null;
}

/** How many non-archived certificate templates use a design. */
export async function countTemplatesUsing(designId: string, tx: DBOrTX = db): Promise<number> {
	const [row] = await tx
		.select({ total: sql<number>`COUNT(*)::int` })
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
		);
	return Number(row?.total ?? 0);
}

/**
 * The designs among `ids` the viewer can see (non-archived, in their workspace), for attaching
 * to a certificate template. Missing ids are unknown to the caller.
 */
export async function findAttachable(
	ids: string[],
	viewer: DesignViewer,
	tx: DBOrTX = db,
): Promise<{ id: string; name: string; isPrivate: boolean }[]> {
	if (ids.length === 0) return [];
	return tx
		.select({ id: design.id, name: design.name, isPrivate: design.isPrivate })
		.from(design)
		.where(and(inArray(design.id, ids), visibleTo(viewer)));
}

/** A page of designs visible to the viewer (without documents) and the total matching count. */
export async function findAll(
	viewer: DesignViewer,
	filters: DesignFilters,
	tx: DBOrTX = db,
): Promise<{ data: DesignSummary[]; total: number }> {
	const conditions: SQL[] = [visibleTo(viewer)];
	if (filters.search) conditions.push(ilike(design.name, `%${escapeLike(filters.search)}%`));
	if (filters.kinds?.length) conditions.push(inArray(design.kind, filters.kinds));
	if (filters.kindsNot?.length) conditions.push(notInArray(design.kind, filters.kindsNot));
	if (filters.createdFrom) conditions.push(gte(design.createdAt, filters.createdFrom));
	if (filters.createdBefore) conditions.push(lt(design.createdAt, filters.createdBefore));
	if (filters.usedInTemplate !== undefined) {
		conditions.push(
			filters.usedInTemplate ? sql`${usedInTemplateCount} > 0` : sql`${usedInTemplateCount} = 0`,
		);
	}
	const where = and(...conditions);

	const direction = filters.sort.startsWith("-") ? desc : asc;
	const sortColumn = filters.sort.endsWith("name") ? sql`lower(${design.name})` : design.createdAt;

	const [data, [count]] = await Promise.all([
		tx
			.select(summaryColumns)
			.from(design)
			.where(where)
			.orderBy(direction(sortColumn), direction(design.id))
			.limit(filters.limit)
			.offset(filters.offset),
		tx.select({ total: sql<number>`COUNT(*)::int` }).from(design).where(where),
	]);
	return { data, total: Number(count?.total ?? 0) };
}

/** Updates a design visible to the viewer; returns `null` if there is none. */
export async function updateIfExists(
	id: string,
	viewer: DesignViewer,
	data: DesignUpdateData,
	tx: DBOrTX = db,
): Promise<Design | null> {
	const [row] = await tx
		.update(design)
		.set({ ...data, updatedAt: sql`NOW()` })
		.where(and(eq(design.id, id), visibleTo(viewer)))
		.returning();
	return row ?? null;
}

/** Archives (soft-deletes) a design visible to the viewer; returns `null` if there is none. */
export async function archive(
	id: string,
	viewer: DesignViewer,
	tx: DBOrTX = db,
): Promise<Design | null> {
	const [row] = await tx
		.update(design)
		.set({ isArchived: true, updatedAt: sql`NOW()` })
		.where(and(eq(design.id, id), visibleTo(viewer)))
		.returning();
	return row ?? null;
}

/** Number of non-archived designs in a workspace (all creators, including private ones). */
export async function countForWorkspace(workspaceId: string, tx: DBOrTX = db): Promise<number> {
	const [row] = await tx
		.select({ total: sql<number>`COUNT(*)::int` })
		.from(design)
		.where(and(eq(design.workspaceId, workspaceId), eq(design.isArchived, false)));
	return Number(row?.total ?? 0);
}

/** A design's document by id within the workspace (archived included: issued certificates keep theirs). */
export async function findDocument(
	id: string,
	workspaceId: string,
	tx: DBOrTX = db,
): Promise<unknown | null> {
	const [row] = await tx
		.select({ document: design.document })
		.from(design)
		.where(and(eq(design.id, id), eq(design.workspaceId, workspaceId)));
	return row?.document ?? null;
}
