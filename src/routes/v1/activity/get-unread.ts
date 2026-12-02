import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { countUnread, findSeenAt } from "@/repositories/activity";
import type { activityApi } from "./index";
import { ActivityUnreadResponseSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["activity"],
	summary: "Unread activity",
	description:
		"How much activity by others (and recipient downloads) the user hasn't seen since they last opened the activity, for the notification badge. Owners and admins only.",
	path: "/unread",
	middleware: [requirePermission("activity", "view")] as const,
	responses: {
		200: {
			description: "The unread count",
			content: { "application/json": { schema: ActivityUnreadResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetActivityUnread = (api: typeof activityApi) =>
	api.openapi(route, async (c) => {
		const userId = c.get("user").id;
		const workspaceId = c.get("workspace").id;
		const seenAt = await findSeenAt(userId, workspaceId);
		const count = await countUnread(userId, workspaceId, seenAt);
		return c.json({ count, seenAt: seenAt?.toISOString() ?? null }, 200);
	});
