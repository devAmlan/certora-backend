import { createMiddleware } from "hono/factory";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { type Action, can, type Resource } from "@/libs/rbac";
import type { HonoEnv } from "@/libs/types/hono-types";

/**
 * Route middleware: allows the request only if the caller's role in the active workspace may
 * perform `action` on `resource` (see `libs/rbac/permissions.ts`); otherwise throws `FORBIDDEN`.
 * The module must apply `authMiddleware` and `activeWorkspaceMiddleware` first.
 */
export const requirePermission = <R extends Resource>(resource: R, action: Action<R>) =>
	createMiddleware<HonoEnv>(async (c, next) => {
		const workspace = c.get("workspace");
		if (!workspace) {
			throw new Error(
				`requirePermission(${resource}, ${action}) ran without an active workspace; apply activeWorkspaceMiddleware first`,
			);
		}
		if (!can(workspace.role, resource, action)) {
			throw new OpenStatusApiError({
				code: "FORBIDDEN",
				message: `Your role (${workspace.role}) does not allow ${action} on ${resource}`,
			});
		}
		await next();
	});
