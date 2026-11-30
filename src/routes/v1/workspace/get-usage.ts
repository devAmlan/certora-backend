import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { getWorkspaceUsage } from "@/services/workspace-progress-service";
import type { workspaceApi } from "./index";
import { WorkspaceUsageResponseSchema } from "./schema";

const getUsageRoute = createRoute({
	method: "get",
	tags: ["workspace"],
	summary: "Active workspace usage",
	description: "Certificate usage this period against the plan limit (sidebar usage meter).",
	path: "/usage",
	request: {},
	responses: {
		200: {
			description: "Usage for the active workspace",
			content: { "application/json": { schema: WorkspaceUsageResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetWorkspaceUsage = (api: typeof workspaceApi) => {
	return api.openapi(getUsageRoute, async (c) => {
		return c.json(await getWorkspaceUsage(c.get("workspace")), 200);
	});
};
