import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { findRecent } from "@/repositories/activity";
import type { activityApi } from "./index";
import { ActivityQuerySchema, PaginatedActivityResponseSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["activity"],
	summary: "Recent activity",
	description:
		"What the team did to certificates and what recipients downloaded, newest first, with how many certificates each item still has waiting. Owners and admins only. Not cached: it backs the dashboard's live feed.",
	path: "/",
	middleware: [requirePermission("activity", "view")] as const,
	request: { query: ActivityQuerySchema },
	responses: {
		200: {
			description: "A page of activity",
			content: { "application/json": { schema: PaginatedActivityResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetAllActivity = (api: typeof activityApi) =>
	api.openapi(route, async (c) => {
		const { limit, offset } = c.req.valid("query");
		const { data, total } = await findRecent(c.get("workspace").id, { limit, offset });
		return c.json(
			{
				data: data.map((item) => ({ ...item, createdAt: item.createdAt.toISOString() })),
				pagination: { limit, offset, total },
			},
			200,
		);
	});
