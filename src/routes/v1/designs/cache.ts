import { redisCache } from "@/libs/cache";

export const DESIGNS_CACHE_PATTERN = "GET:/v1/designs*";

/** Drops every cached design list. Never throws: a Redis failure must not fail the mutation. */
export async function invalidateDesignCache(): Promise<void> {
	try {
		const deleted = await redisCache.deletePattern(DESIGNS_CACHE_PATTERN);
		if (deleted > 0) console.log(`🔄 [designs] invalidated ${deleted} cached list(s)`);
	} catch (err) {
		console.error(
			"❌ [designs] cache invalidation failed:",
			err instanceof Error ? err.message : err,
		);
	}
}
