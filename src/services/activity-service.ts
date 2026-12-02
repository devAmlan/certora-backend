import { publishWorkspaceEvent } from "@/libs/events";
import { type ActivityCreateData, record } from "@/repositories/activity";

const LOG = "[activity]";

/** the `certificates.changed` reasons, which are also activity types */
type ChangeReason = Exclude<ActivityCreateData["type"], "unapproved">;

/**
 * Logs a change to certificates in the workspace's activity and tells its open apps. Call after
 * the change is committed. Never throws: a failed log or publish must not fail the action.
 */
export async function announceCertificateChange(change: ActivityCreateData): Promise<void> {
	if (change.count === 0) return;
	const isRecorded = await record(change).then(
		() => true,
		(err: unknown) => {
			console.error(`❌ ${LOG} not recorded:`, err instanceof Error ? err.message : err);
			return false;
		},
	);
	if (isRecorded) {
		await publishWorkspaceEvent(change.workspaceId, {
			type: "activity.created",
			activityType: change.type,
			actorId: change.actorId,
		});
	}
	// undoing an approval puts certificates back in the queue, like a resubmission
	const reason: ChangeReason = change.type === "unapproved" ? "resubmitted" : change.type;
	await publishWorkspaceEvent(change.workspaceId, {
		type: "certificates.changed",
		reason,
		count: change.count,
		actorId: change.actorId,
		...(change.issuanceId ? { issuanceId: change.issuanceId } : {}),
	});
}

/** Tells the workspace's open apps a recipient downloaded a certificate (after it is recorded). */
export async function announceDownload(workspaceId: string): Promise<void> {
	await publishWorkspaceEvent(workspaceId, {
		type: "activity.created",
		activityType: "downloaded",
		actorId: null,
	});
}
