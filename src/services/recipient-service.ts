import { db } from "@/drizzle/db";
import { redisCache } from "@/libs/cache";
import { archiveByRecipients } from "@/repositories/certificate";
import { archiveMany } from "@/repositories/recipient";
import { announceCertificateChange } from "@/services/activity-service";

const LOG = "[recipients]";
/** recipient and certificate lists plus the dashboard all change when recipients are deleted */
const CACHE_PATTERNS = ["GET:/v1/recipients*", "GET:/v1/certificates*", "GET:/v1/dashboard*"];

/** Drops cached recipient lists. Never throws: Redis must not fail the mutation. */
export async function invalidateRecipientCache(
	patterns: readonly string[] = ["GET:/v1/recipients*"],
) {
	try {
		const counts = await Promise.all(patterns.map((pattern) => redisCache.deletePattern(pattern)));
		const deleted = counts.reduce((sum, n) => sum + n, 0);
		if (deleted > 0) console.log(`🔄 ${LOG} invalidated ${deleted} cached list(s)`);
	} catch (err) {
		console.error(`❌ ${LOG} cache invalidation failed:`, err instanceof Error ? err.message : err);
	}
}

/**
 * Archives recipients and all their certificates in one transaction (their public verification
 * pages stop working), then clears caches and tells open apps. Deleted certificates still count
 * toward plan usage. Unknown or already-deleted ids are skipped.
 */
export async function deleteRecipients(
	ids: readonly string[],
	workspaceId: string,
	actorId: string,
): Promise<{ deletedRecipients: number; deletedCertificates: number }> {
	const result = await db.transaction(async (tx) => {
		const archived = await archiveMany(ids, workspaceId, tx);
		const deletedCertificates = await archiveByRecipients(archived, workspaceId, tx);
		return { deletedRecipients: archived.length, deletedCertificates };
	});
	if (result.deletedRecipients > 0) await invalidateRecipientCache(CACHE_PATTERNS);
	if (result.deletedCertificates > 0) {
		await announceCertificateChange({
			workspaceId,
			actorId,
			type: "deleted",
			count: result.deletedCertificates,
		});
	}
	return result;
}
