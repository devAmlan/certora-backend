import { type ReviewAction, reviewMany } from "@/repositories/certificate";
import { invalidateCertificateCache } from "@/routes/v1/certificates/cache";
import { announceCertificateChange } from "@/services/activity-service";

const ACTIVITY = {
	approve: "approved",
	reject: "rejected",
	submit: "resubmitted",
	unapprove: "unapproved",
} as const satisfies Record<ReviewAction, string>;

/**
 * Approves, rejects, resubmits or unapproves certificates (see `reviewMany`), then drops cached
 * lists, logs the activity and tells the workspace's open apps. Returns the ids that changed.
 */
export async function reviewCertificates(
	workspaceId: string,
	ids: readonly string[],
	action: ReviewAction,
	review: { userId: string; reason?: string | null },
): Promise<string[]> {
	const changed = await reviewMany(ids, workspaceId, action, review);
	if (changed.length === 0) return changed;
	await invalidateCertificateCache();
	await announceCertificateChange({
		workspaceId,
		actorId: review.userId,
		type: ACTIVITY[action],
		count: changed.length,
		certificateIds: changed,
		reason: action === "reject" ? (review.reason ?? null) : null,
	});
	return changed;
}
