import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { permissionSettings, updateRolePermissions } from "@/services/permission-service";
import type { workspaceApi } from "./index";
import {
	PermissionSettingsResponseSchema,
	PutRolePermissionsSchema,
	RoleParamSchema,
} from "./schema";

const route = createRoute({
	method: "put",
	tags: ["workspace"],
	summary: "Set a role's permissions",
	description:
		"Owners only. Switches permissions on or off for everyone with the role, except people with their own exception. Only the given keys change.",
	path: "/permissions/roles/{role}",
	middleware: [requirePermission("member", "manage")] as const,
	request: {
		params: RoleParamSchema,
		body: {
			description: "Permissions to change",
			required: true,
			content: { "application/json": { schema: PutRolePermissionsSchema } },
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

export const registerPutRolePermissions = (api: typeof workspaceApi) =>
	api.openapi(route, async (c) => {
		const workspaceId = c.get("workspace").id;
		await updateRolePermissions(
			workspaceId,
			c.req.valid("param").role,
			c.req.valid("json"),
			c.get("user").id,
		);
		return c.json(await permissionSettings(workspaceId), 200);
	});
