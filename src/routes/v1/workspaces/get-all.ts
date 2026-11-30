import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { ensureWorkspacesForUser } from "@/services/workspace-service";
import type { workspacesApi } from "./index";
import { WorkspaceListResponseSchema } from "./schema";

const getAllRoute = createRoute({
	method: "get",
	tags: ["workspace"],
	summary: "List my workspaces",
	description: "Every workspace the caller is a member of, for the team switcher.",
	path: "/",
	request: {},
	responses: {
		200: {
			description: "The caller's workspaces",
			content: { "application/json": { schema: WorkspaceListResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetAllWorkspaces = (api: typeof workspacesApi) => {
	return api.openapi(getAllRoute, async (c) => {
		const data = await ensureWorkspacesForUser(c.get("user"));
		return c.json({ data }, 200);
	});
};
