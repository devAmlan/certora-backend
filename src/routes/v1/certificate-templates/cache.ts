import { redisCache } from "@/libs/cache";

/** Template lists, plus design lists, which show how many templates use each design. */
const PATTERNS = ["GET:/v1/certificate-templates*", "GET:/v1/designs*"] as const;

/** Drops cached template and design lists. Never throws: a Redis failure must not fail the mutation. */
export async function invalidateCertificateTemplateCache(): Promise<void> {
	try {
		const counts = await Promise.all(PATTERNS.map((pattern) => redisCache.deletePattern(pattern)));
		const deleted = counts.reduce((sum, n) => sum + n, 0);
		if (deleted > 0)
			console.log(`🔄 [certificate-templates] invalidated ${deleted} cached list(s)`);
	} catch (err) {
		console.error(
			"❌ [certificate-templates] cache invalidation failed:",
			err instanceof Error ? err.message : err,
		);
	}
}
