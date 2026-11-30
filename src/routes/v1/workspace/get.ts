import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import type { workspaceApi } from "./index";
import { WorkspaceResponseSchema } from "./schema";

const getRoute = createRoute({
	method: "get",
	tags: ["workspace"],
	summary: "Active workspace",
	description: "The workspace the session is working in, with the caller's role.",
	path: "/",
	request: {},
	responses: {
		200: {
			description: "The active workspace",
			content: { "application/json": { schema: WorkspaceResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetWorkspace = (api: typeof workspaceApi) => {
	return api.openapi(getRoute, async (c) => {
		return c.json(c.get("workspace"), 200);
	});
};
