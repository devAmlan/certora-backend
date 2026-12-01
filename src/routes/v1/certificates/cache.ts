import { redisCache } from "@/libs/cache";

/** certificate lists, plus the dashboard numbers derived from them */
const PATTERNS = ["GET:/v1/certificates*", "GET:/v1/dashboard*"] as const;

/** Drops cached certificate lists and dashboard stats. Never throws: Redis must not fail the mutation. */
export async function invalidateCertificateCache(): Promise<void> {
	try {
		const counts = await Promise.all(PATTERNS.map((pattern) => redisCache.deletePattern(pattern)));
		const deleted = counts.reduce((sum, n) => sum + n, 0);
		if (deleted > 0) console.log(`🔄 [certificates] invalidated ${deleted} cached list(s)`);
	} catch (err) {
		console.error(
			"❌ [certificates] cache invalidation failed:",
			err instanceof Error ? err.message : err,
		);
	}
}
