import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { permissionSettings } from "@/services/permission-service";
import type { workspaceApi } from "./index";
import { PermissionSettingsResponseSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["workspace"],
	summary: "Permission settings",
	description:
		"Owners only. The permissions the owner can switch, each role's setting, and per-person exceptions.",
	path: "/permissions",
	middleware: [requirePermission("member", "manage")] as const,
	responses: {
		200: {
			description: "The workspace's permission settings",
			content: { "application/json": { schema: PermissionSettingsResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetPermissions = (api: typeof workspaceApi) =>
	api.openapi(route, async (c) => c.json(await permissionSettings(c.get("workspace").id), 200));
