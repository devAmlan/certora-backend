import { createMiddleware } from "hono/factory";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { type Action, can, type Resource, toggleableKey } from "@/libs/rbac";
import type { HonoEnv } from "@/libs/types/hono-types";
import { hasPermission } from "@/services/permission-service";

/**
 * Route middleware: allows the request only if the caller may perform `action` on `resource` in
 * the active workspace; otherwise throws `FORBIDDEN`. Most permissions come from the role matrix
 * (`libs/rbac/permissions.ts`); switchable ones (`libs/rbac/toggleable.ts`) also apply the owner's
 * per-role and per-person settings. The module must apply `authMiddleware` and
 * `activeWorkspaceMiddleware` first.
 */
export const requirePermission = <R extends Resource>(resource: R, action: Action<R>) =>
	createMiddleware<HonoEnv>(async (c, next) => {
		const workspace = c.get("workspace");
		if (!workspace) {
			throw new Error(
				`requirePermission(${resource}, ${action}) ran without an active workspace; apply activeWorkspaceMiddleware first`,
			);
		}
		const key = toggleableKey(resource, action);
		if (key) {
			if (!(await hasPermission(workspace.id, c.get("user").id, workspace.role, key))) {
				throw new OpenStatusApiError({
					code: "FORBIDDEN",
					message: "The workspace owner has turned this off for you",
				});
			}
		} else if (!can(workspace.role, resource, action)) {
			throw new OpenStatusApiError({
				code: "FORBIDDEN",
				message: `Your role (${workspace.role}) does not allow ${action} on ${resource}`,
			});
		}
		await next();
	});
