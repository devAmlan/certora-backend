import type { Redis } from "ioredis";
import { redis } from "@/libs/cache";

/**
 * Things that changed in a workspace, pushed to its open apps over Server-Sent Events. Small and
 * id-only: clients refetch what they show. (A notification centre can build on these later.)
 */
export type WorkspaceEvent =
	| {
			type: "certificates.changed";
			/** what happened; `count` certificates were affected */
			reason:
				| "issued"
				| "submitted_for_approval"
				| "approved"
				| "rejected"
				| "resubmitted"
				| "deleted";
			count: number;
			/** who did it (`null` for background jobs) */
			actorId: string | null;
			/** the issuance, for changes made by an issuing job */
			issuanceId?: string;
	  }
	| {
			/**
			 * something was added to the workspace's activity (the notification centre): a team
			 * action or a recipient download. Apps refetch the feed and the unread count.
			 */
			type: "activity.created";
			activityType:
				| "issued"
				| "submitted_for_approval"
				| "approved"
				| "rejected"
				| "resubmitted"
				| "unapproved"
				| "deleted"
				| "downloaded";
			/** who did it (`null` for recipients and background jobs) */
			actorId: string | null;
	  }
	| {
			/** the owner changed who may do what; apps refetch the session's permissions */
			type: "permissions.changed";
			actorId: string;
	  }
	| {
			type: "issuance.progress";
			issuanceId: string;
			status: "running" | "succeeded" | "failed";
			processed: number;
			total: number;
	  };

type Listener = (event: WorkspaceEvent & { at: string }) => void;

const CHANNEL_PREFIX = "events:workspace:";
const LOG = "[events]";

/** listeners in this process, by workspace id */
const listeners = new Map<string, Set<Listener>>();

function deliver(workspaceId: string, payload: WorkspaceEvent & { at: string }): void {
	for (const listener of listeners.get(workspaceId) ?? []) {
		try {
			listener(payload);
		} catch (err) {
			console.error(`❌ ${LOG} listener failed:`, err instanceof Error ? err.message : err);
		}
	}
}

/** One subscriber connection per process (a subscribed ioredis client can't run other commands). */
let subscriber: Redis | undefined;

function getSubscriber(): Redis {
	if (subscriber) return subscriber;
	subscriber = redis.duplicate();
	subscriber.on("error", (err: Error) => console.error(`❌ ${LOG} subscriber: ${err.message}`));
	subscriber.on("message", (channel: string, message: string) => {
		if (!channel.startsWith(CHANNEL_PREFIX)) return;
		try {
			deliver(channel.slice(CHANNEL_PREFIX.length), JSON.parse(message));
		} catch (err) {
			console.error(
				`❌ ${LOG} bad message on ${channel}:`,
				err instanceof Error ? err.message : err,
			);
		}
	});
	return subscriber;
}

/**
 * Publishes an event to everyone watching the workspace, on every server instance (Redis pub/sub).
 * Never throws: if Redis is down, it still reaches listeners in this process.
 */
export async function publishWorkspaceEvent(
	workspaceId: string,
	event: WorkspaceEvent,
): Promise<void> {
	const payload = { ...event, at: new Date().toISOString() };
	try {
		await redis.publish(`${CHANNEL_PREFIX}${workspaceId}`, JSON.stringify(payload));
	} catch (err) {
		console.error(
			`❌ ${LOG} publish failed, delivering locally:`,
			err instanceof Error ? err.message : err,
		);
		deliver(workspaceId, payload);
	}
}

/** Calls `listener` for each event in the workspace until the returned function is called. */
export function subscribeWorkspace(workspaceId: string, listener: Listener): () => void {
	let set = listeners.get(workspaceId);
	if (!set) {
		set = new Set();
		listeners.set(workspaceId, set);
		getSubscriber()
			.subscribe(`${CHANNEL_PREFIX}${workspaceId}`)
			.catch((err: unknown) =>
				console.error(`❌ ${LOG} subscribe failed:`, err instanceof Error ? err.message : err),
			);
	}
	set.add(listener);
	return () => {
		const current = listeners.get(workspaceId);
		if (!current) return;
		current.delete(listener);
		if (current.size === 0) {
			listeners.delete(workspaceId);
			subscriber?.unsubscribe(`${CHANNEL_PREFIX}${workspaceId}`).catch(() => undefined);
		}
	};
}
