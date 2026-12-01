import { redisCache } from "@/libs/cache";

export const GALLERY_CACHE_PATTERN = "GET:/v1/gallery*";

/** Drops cached gallery lists (after seeding). Never throws. */
export async function invalidateGalleryCache(): Promise<number> {
	try {
		return await redisCache.deletePattern(GALLERY_CACHE_PATTERN);
	} catch (err) {
		console.error(
			"❌ [gallery] cache invalidation failed:",
			err instanceof Error ? err.message : err,
		);
		return 0;
	}
}
