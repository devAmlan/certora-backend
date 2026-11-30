import { createMiddleware } from "hono/factory";
import type { HonoEnv } from "@/libs/types/hono-types";
import { resolveActiveWorkspace } from "@/services/workspace-service";

/**
 * Resolves the session's active workspace (with the caller's role) and sets `workspace` on the
 * context. Must run after `authMiddleware`.
 */
export const activeWorkspaceMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
	c.set("workspace", await resolveActiveWorkspace(c.get("user"), c.get("session")));
	await next();
});
