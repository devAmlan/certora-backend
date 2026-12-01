import { redisCache } from "@/libs/cache";

const PATTERN = "GET:/v1/certificates*";

/** Drops cached certificate lists. Never throws: a Redis failure must not fail the mutation. */
export async function invalidateCertificateCache(): Promise<void> {
	try {
		const deleted = await redisCache.deletePattern(PATTERN);
		if (deleted > 0) console.log(`🔄 [certificates] invalidated ${deleted} cached list(s)`);
	} catch (err) {
		console.error(
			"❌ [certificates] cache invalidation failed:",
			err instanceof Error ? err.message : err,
		);
	}
}
