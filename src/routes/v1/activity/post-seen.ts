import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { markSeen } from "@/repositories/activity";
import type { activityApi } from "./index";
import { ActivityUnreadResponseSchema } from "./schema";

const route = createRoute({
	method: "post",
	tags: ["activity"],
	summary: "Mark activity as seen",
	description:
		"Marks all the workspace's activity up to now as seen by the user, clearing their notification badge. Owners and admins only.",
	path: "/seen",
	middleware: [requirePermission("activity", "view")] as const,
	responses: {
		200: {
			description: "Nothing is unread anymore",
			content: { "application/json": { schema: ActivityUnreadResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostActivitySeen = (api: typeof activityApi) =>
	api.openapi(route, async (c) => {
		const seenAt = await markSeen(c.get("user").id, c.get("workspace").id);
		return c.json({ count: 0, seenAt: seenAt.toISOString() }, 200);
	});
