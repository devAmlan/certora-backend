/**
 * Seeds the design gallery: uploads template artwork to S3 (`builtin/<name>.svg`) and upserts
 * the templates from `src/drizzle/seed/gallery` by slug. Templates no longer defined there are
 * archived. Idempotent: re-running only re-uploads artwork and touches changed rows.
 *
 *   pnpm seed:gallery:dry-run   # validate and print what would change
 *   pnpm seed:gallery           # apply to the dev database / bucket
 */
import { isDeepStrictEqual } from "node:util";
import { db } from "@/drizzle/db";
import { ARTWORK } from "@/drizzle/seed/gallery/artwork";
import { GALLERY_TEMPLATES } from "@/drizzle/seed/gallery/templates";
import { redis, redisCache } from "@/libs/cache";
import { assetsBaseUrl, assetsBucket, putPublicAsset } from "@/libs/s3";
import { archiveBySlugs, findAllSlugs, upsertBySlug } from "@/repositories/gallery";
import { DesignDocumentSchema } from "@/routes/v1/designs/schema";
import { invalidateGalleryCache } from "@/routes/v1/gallery/cache";
import { BUILTIN_ASSET_CACHE_PREFIX } from "@/routes/v1/public/get-builtin-asset";

const LOG = "[seed-gallery]";
const DRY_RUN = process.env.DRY_RUN?.toLowerCase() === "true" || process.argv.includes("--dry-run");
const ASSET_PREFIX = "builtin/";
const BUILTIN = "builtin:";
const CACHE_CONTROL = "public, max-age=86400";
/** SVGs are served from our CDN, so they must not run script or load external resources. */
const UNSAFE_SVG = /<script|\son\w+\s*=|(?:href|src)\s*=\s*["'](?:https?:|\/\/|javascript:)/i;

type Problem = string;

function validate(): Problem[] {
	const problems: Problem[] = [];
	const slugs = new Set<string>();
	const usedArtwork = new Set<string>();

	for (const template of GALLERY_TEMPLATES) {
		if (slugs.has(template.slug)) problems.push(`${template.slug}: duplicate slug`);
		slugs.add(template.slug);

		const parsed = DesignDocumentSchema.safeParse(template.document);
		if (!parsed.success) {
			problems.push(
				`${template.slug}: invalid document: ${parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`,
			);
			continue;
		}
		if (parsed.data.page.orientation !== template.orientation) {
			problems.push(
				`${template.slug}: page orientation ${parsed.data.page.orientation} ≠ ${template.orientation}`,
			);
		}
		for (const element of parsed.data.elements) {
			if (element.kind !== "image") continue;
			if (!element.assetId.startsWith(BUILTIN)) {
				problems.push(`${template.slug}: image ${element.id} must use a builtin: asset`);
				continue;
			}
			const name = element.assetId.slice(BUILTIN.length);
			usedArtwork.add(name);
			if (!(name in ARTWORK)) problems.push(`${template.slug}: unknown artwork ${element.assetId}`);
		}
	}

	for (const [name, svg] of Object.entries(ARTWORK)) {
		if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name))
			problems.push(`artwork ${name}: name must be kebab-case`);
		if (UNSAFE_SVG.test(svg))
			problems.push(`artwork ${name}: contains script, event handlers or external references`);
		if (!usedArtwork.has(name))
			console.warn(`⚠️ ${LOG} artwork ${name} is not used by any template`);
	}
	return problems;
}

async function main(): Promise<void> {
	console.log(`${LOG} ${DRY_RUN ? "DRY RUN — nothing will be written" : "applying"}`);

	const problems = validate();
	if (problems.length > 0) {
		for (const problem of problems) console.error(`❌ ${LOG} ${problem}`);
		throw new Error(`${problems.length} problem(s); nothing was changed`);
	}
	console.log(
		`✅ ${LOG} ${GALLERY_TEMPLATES.length} templates and ${Object.keys(ARTWORK).length} artwork files are valid`,
	);

	// fail fast on missing AWS/CDN env before writing anything
	const bucket = assetsBucket();
	const baseUrl = assetsBaseUrl();

	const existing = await findAllSlugs();
	const plan = GALLERY_TEMPLATES.map((template) => {
		const current = existing.get(template.slug);
		const next = {
			name: template.name,
			category: template.category,
			orientation: template.orientation,
			sortOrder: template.sortOrder,
			document: template.document,
		};
		const status = !current
			? "create"
			: current.isArchived ||
					!isDeepStrictEqual(
						{
							name: current.name,
							category: current.category,
							orientation: current.orientation,
							sortOrder: current.sortOrder,
							document: current.document,
						},
						next,
					)
				? "update"
				: "unchanged";
		return { template, status };
	});
	const seeded = new Set(GALLERY_TEMPLATES.map((t) => t.slug));
	const toArchive = [...existing.values()].filter(
		(row) => !seeded.has(row.slug) && !row.isArchived,
	);

	for (const name of Object.keys(ARTWORK)) {
		console.log(
			`${LOG} upload s3://${bucket}/${ASSET_PREFIX}${name}.svg → ${baseUrl}/${ASSET_PREFIX}${name}.svg`,
		);
	}
	for (const { template, status } of plan)
		console.log(`${LOG} ${status.padEnd(9)} ${template.slug}`);
	for (const row of toArchive) console.log(`${LOG} archive   ${row.slug}`);

	if (DRY_RUN) {
		console.log(`${LOG} dry run complete`);
		return;
	}

	await Promise.all(
		Object.entries(ARTWORK).map(([name, svg]) =>
			putPublicAsset({
				key: `${ASSET_PREFIX}${name}.svg`,
				body: svg,
				contentType: "image/svg+xml",
				cacheControl: CACHE_CONTROL,
			}),
		),
	);
	console.log(`✅ ${LOG} uploaded ${Object.keys(ARTWORK).length} artwork files`);

	const changed = plan.filter((p) => p.status !== "unchanged");
	const archived = await db.transaction(async (tx) => {
		for (const { template } of changed) await upsertBySlug(template, tx);
		return archiveBySlugs(
			toArchive.map((row) => row.slug),
			tx,
		);
	});
	console.log(`✅ ${LOG} ${changed.length} template(s) created/updated, ${archived} archived`);

	const invalidated = await invalidateGalleryCache();
	const assets = await redisCache.deletePattern(`${BUILTIN_ASSET_CACHE_PREFIX}*`).catch(() => 0);
	console.log(
		`🔄 ${LOG} invalidated ${invalidated} cached gallery list(s) and ${assets} cached asset(s)`,
	);
}

main()
	.then(() => {
		redis.disconnect();
		process.exit(0);
	})
	.catch((err: unknown) => {
		console.error(`❌ ${LOG}`, err instanceof Error ? err.message : err);
		redis.disconnect();
		process.exit(1);
	});
