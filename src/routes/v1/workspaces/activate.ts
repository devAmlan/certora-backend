import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { setActiveWorkspace } from "@/repositories/session";
import { findById, findForMember } from "@/repositories/workspace";
import { WorkspaceResponseSchema } from "@/routes/v1/workspace/schema";
import type { workspacesApi } from "./index";
import { WorkspaceIdParamSchema } from "./schema";

const activateRoute = createRoute({
	method: "post",
	tags: ["workspace"],
	summary: "Switch workspace",
	description: "Makes this workspace the session's active workspace.",
	path: "/{workspaceId}/activate",
	request: { params: WorkspaceIdParamSchema },
	responses: {
		200: {
			description: "The newly active workspace",
			content: { "application/json": { schema: WorkspaceResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostActivateWorkspace = (api: typeof workspacesApi) => {
	return api.openapi(activateRoute, async (c) => {
		const { workspaceId } = c.req.valid("param");
		const user = c.get("user");

		const membership = await findForMember(workspaceId, user.id);
		if (!membership) {
			const exists = await findById(workspaceId);
			throw exists
				? new OpenStatusApiError({
						code: "FORBIDDEN",
						message: "You are not a member of this workspace",
					})
				: new OpenStatusApiError({ code: "NOT_FOUND", message: "Workspace not found" });
		}

		await setActiveWorkspace(c.get("session").id, workspaceId);
		return c.json(membership, 200);
	});
};
