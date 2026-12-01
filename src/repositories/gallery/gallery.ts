import { and, asc, eq, inArray, type SQL, sql } from "drizzle-orm";
import { db } from "@/drizzle/db";
import { galleryTemplate } from "@/drizzle/schema";
import type { DBOrTX } from "@/libs/types/db-types";

export type GalleryTemplate = typeof galleryTemplate.$inferSelect;
export type GalleryCategory = GalleryTemplate["category"];
export type PageOrientation = GalleryTemplate["orientation"];

export type GalleryTemplateUpsertData = {
	slug: string;
	name: string;
	category: GalleryCategory;
	orientation: PageOrientation;
	document: unknown;
	sortOrder: number;
};

export type GalleryTemplateFilters = {
	limit: number;
	offset: number;
	category?: GalleryCategory;
	orientation?: PageOrientation;
};

/** A page of non-archived templates (stable order) and the total matching count. */
export async function findAllTemplates(
	filters: GalleryTemplateFilters,
	tx: DBOrTX = db,
): Promise<{ data: GalleryTemplate[]; total: number }> {
	const conditions: SQL[] = [eq(galleryTemplate.isArchived, false)];
	if (filters.category) conditions.push(eq(galleryTemplate.category, filters.category));
	if (filters.orientation) conditions.push(eq(galleryTemplate.orientation, filters.orientation));
	const where = and(...conditions);

	const [data, [count]] = await Promise.all([
		tx
			.select()
			.from(galleryTemplate)
			.where(where)
			.orderBy(asc(galleryTemplate.sortOrder), asc(galleryTemplate.name), asc(galleryTemplate.id))
			.limit(filters.limit)
			.offset(filters.offset),
		tx.select({ total: sql<number>`COUNT(*)::int` }).from(galleryTemplate).where(where),
	]);
	return { data, total: Number(count?.total ?? 0) };
}

export async function findTemplateById(
	id: string,
	tx: DBOrTX = db,
): Promise<GalleryTemplate | null> {
	const [row] = await tx
		.select()
		.from(galleryTemplate)
		.where(and(eq(galleryTemplate.id, id), eq(galleryTemplate.isArchived, false)));
	return row ?? null;
}

/** Inserts or updates a template by `slug` (the seed's stable key); un-archives it. */
export async function upsertBySlug(
	data: GalleryTemplateUpsertData,
	tx: DBOrTX = db,
): Promise<GalleryTemplate> {
	const [row] = await tx
		.insert(galleryTemplate)
		.values(data)
		.onConflictDoUpdate({
			target: galleryTemplate.slug,
			set: {
				name: data.name,
				category: data.category,
				orientation: data.orientation,
				document: data.document,
				sortOrder: data.sortOrder,
				isArchived: false,
				updatedAt: sql`NOW()`,
			},
		})
		.returning();
	if (!row) throw new Error(`Failed to upsert gallery template ${data.slug}`);
	return row;
}

/** Templates by slug, including archived ones (used by the seed to report changes). */
export async function findAllSlugs(tx: DBOrTX = db): Promise<Map<string, GalleryTemplate>> {
	const rows = await tx.select().from(galleryTemplate);
	return new Map(rows.map((row) => [row.slug, row]));
}

/** Archives templates by slug (the seed archives those it no longer defines). Returns how many changed. */
export async function archiveBySlugs(slugs: readonly string[], tx: DBOrTX = db): Promise<number> {
	if (slugs.length === 0) return 0;
	const rows = await tx
		.update(galleryTemplate)
		.set({ isArchived: true, updatedAt: sql`NOW()` })
		.where(and(inArray(galleryTemplate.slug, [...slugs]), eq(galleryTemplate.isArchived, false)))
		.returning({ id: galleryTemplate.id });
	return rows.length;
}
