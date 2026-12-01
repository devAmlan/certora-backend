import { redisCache } from "@/libs/cache";

/** Design lists, plus template lists, which embed design names. */
const PATTERNS = ["GET:/v1/designs*", "GET:/v1/certificate-templates*"] as const;

/** Drops cached design and certificate template lists. Never throws: a Redis failure must not fail the mutation. */
export async function invalidateDesignCache(): Promise<void> {
	try {
		const counts = await Promise.all(PATTERNS.map((pattern) => redisCache.deletePattern(pattern)));
		const deleted = counts.reduce((sum, n) => sum + n, 0);
		if (deleted > 0) console.log(`🔄 [designs] invalidated ${deleted} cached list(s)`);
	} catch (err) {
		console.error(
			"❌ [designs] cache invalidation failed:",
			err instanceof Error ? err.message : err,
		);
	}
}
