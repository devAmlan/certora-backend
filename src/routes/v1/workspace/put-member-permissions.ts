import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { permissionSettings, updateMemberPermissions } from "@/services/permission-service";
import type { workspaceApi } from "./index";
import {
	MemberIdParamSchema,
	PermissionSettingsResponseSchema,
	PutMemberPermissionsSchema,
} from "./schema";

const route = createRoute({
	method: "put",
	tags: ["workspace"],
	summary: "Set a person's permission exceptions",
	description:
		"Owners only. `true` allows and `false` blocks this person whatever their role says; `null` removes the exception. Only the given keys change. 400 for the owner (always allowed), 404 if they aren't in the workspace.",
	path: "/permissions/members/{userId}",
	middleware: [requirePermission("member", "manage")] as const,
	request: {
		params: MemberIdParamSchema,
		body: {
			description: "Exceptions to set or clear",
			required: true,
			content: { "application/json": { schema: PutMemberPermissionsSchema } },
		},
	},
	responses: {
		200: {
			description: "The updated permission settings",
			content: { "application/json": { schema: PermissionSettingsResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPutMemberPermissions = (api: typeof workspaceApi) =>
	api.openapi(route, async (c) => {
		const workspaceId = c.get("workspace").id;
		await updateMemberPermissions(
			workspaceId,
			c.req.valid("param").userId,
			c.req.valid("json"),
			c.get("user").id,
		);
		return c.json(await permissionSettings(workspaceId), 200);
	});
