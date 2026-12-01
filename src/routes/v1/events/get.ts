import { createRoute } from "@hono/zod-openapi";
import { streamSSE } from "hono/streaming";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { subscribeWorkspace, type WorkspaceEvent } from "@/libs/events";
import type { eventsApi } from "./index";
import { EventStreamSchema } from "./schema";

/** a comment line this often keeps proxies and load balancers from closing an idle stream */
const KEEPALIVE_MS = 25_000;

const route = createRoute({
	method: "get",
	tags: ["events"],
	summary: "Live workspace events",
	description:
		"A Server-Sent Events stream of changes in the active workspace (certificates issued, approved, rejected or deleted; issuing progress). Clients refetch what they show. Reconnect after switching workspace.",
	path: "/",
	responses: {
		200: {
			description: "The event stream",
			content: { "text/event-stream": { schema: EventStreamSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetEvents = (api: typeof eventsApi) =>
	api.openapi(route, (c) => {
		const workspaceId = c.get("workspace").id;
		// tell Nginx not to buffer, or events arrive in batches
		c.header("X-Accel-Buffering", "no");
		c.header("Cache-Control", "no-cache, no-transform");
		return streamSSE(c, async (stream) => {
			const queue: (WorkspaceEvent & { at: string })[] = [];
			let wake: (() => void) | undefined;
			const unsubscribe = subscribeWorkspace(workspaceId, (event) => {
				queue.push(event);
				wake?.();
			});
			const keepalive = setInterval(() => {
				void stream.write(": keepalive\n\n");
			}, KEEPALIVE_MS);
			stream.onAbort(() => {
				clearInterval(keepalive);
				unsubscribe();
				wake?.();
			});

			await stream.writeSSE({ event: "ready", data: JSON.stringify({ workspaceId }) });
			while (!stream.aborted) {
				const event = queue.shift();
				if (event) {
					await stream.writeSSE({ event: event.type, data: JSON.stringify(event) });
					continue;
				}
				await new Promise<void>((resolve) => {
					wake = resolve;
				});
				wake = undefined;
			}
		});
	});
