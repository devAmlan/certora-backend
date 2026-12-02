import { createRoute } from "@hono/zod-openapi";
import { toPublicUser } from "@/auth/auth-helpers";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { authMiddleware } from "@/middlewares/auth";
import { allPermissions } from "@/services/permission-service";
import { ensureWorkspacesForUser } from "@/services/workspace-service";
import type { authApi } from "./index";
import { MeResponseSchema } from "./schema";

const meRoute = createRoute({
	method: "get",
	tags: ["auth"],
	summary: "Current user",
	description:
		"The signed-in user, their workspaces, the session's active workspace and what they may do in it.",
	path: "/me",
	middleware: [authMiddleware],
	request: {},
	responses: {
		200: {
			description: "The signed-in user",
			content: { "application/json": { schema: MeResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetMe = (api: typeof authApi) => {
	return api.openapi(meRoute, async (c) => {
		const user = c.get("user");
		const session = c.get("session");

		const workspaces = await ensureWorkspacesForUser(user);
		const active = workspaces.find((w) => w.id === session.activeWorkspaceId) ?? workspaces[0];
		if (!active) throw new Error("User has no workspace");

		const permissions = await allPermissions(active.id, user.id, active.role);
		return c.json(
			{ user: toPublicUser(user), workspaces, activeWorkspaceId: active.id, permissions },
			200,
		);
	});
};
