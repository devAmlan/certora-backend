import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { updateIfExists } from "@/repositories/workspace";
import type { workspaceApi } from "./index";
import { PatchWorkspaceSchema, WorkspaceResponseSchema } from "./schema";

const EDITOR_ROLES = new Set(["owner", "admin"]);

const patchRoute = createRoute({
	method: "patch",
	tags: ["workspace"],
	summary: "Update the active workspace",
	description: "Owners and admins only. Only the fields provided change.",
	path: "/",
	request: {
		body: {
			description: "Fields to update",
			content: { "application/json": { schema: PatchWorkspaceSchema } },
		},
	},
	responses: {
		200: {
			description: "The workspace was updated",
			content: { "application/json": { schema: WorkspaceResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPatchWorkspace = (api: typeof workspaceApi) => {
	return api.openapi(patchRoute, async (c) => {
		const body = c.req.valid("json");
		const active = c.get("workspace");

		if (!EDITOR_ROLES.has(active.role)) {
			throw new OpenStatusApiError({
				code: "FORBIDDEN",
				message: "Only workspace owners and admins can change workspace settings",
			});
		}

		const updated = await updateIfExists(active.id, body);
		if (!updated) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Workspace not found" });
		}

		return c.json(
			{
				id: updated.id,
				name: updated.name,
				plan: updated.plan,
				role: active.role,
				supportEmail: updated.supportEmail,
			},
			200,
		);
	});
};
