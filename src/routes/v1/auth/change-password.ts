import { createRoute } from "@hono/zod-openapi";
import { auth } from "@/auth/auth";
import { forwardAuthCookies, toApiError } from "@/auth/auth-helpers";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { authMiddleware } from "@/middlewares/auth";
import type { authApi } from "./index";
import { ChangePasswordSchema } from "./schema";

const route = createRoute({
	method: "post",
	tags: ["auth"],
	summary: "Change password",
	description:
		"Changes the signed-in user's password and signs out their other sessions (this one stays signed in). 400: the current password is wrong.",
	path: "/change-password",
	middleware: [authMiddleware],
	request: {
		body: {
			description: "Current and new password",
			required: true,
			content: { "application/json": { schema: ChangePasswordSchema } },
		},
	},
	responses: {
		204: { description: "Password changed" },
		...openApiErrorResponses,
	},
});

export const registerPostChangePassword = (api: typeof authApi) =>
	api.openapi(route, async (c) => {
		const body = c.req.valid("json");
		const { headers } = await auth.api
			.changePassword({
				body: { ...body, revokeOtherSessions: true },
				headers: c.req.raw.headers,
				returnHeaders: true,
			})
			.catch(toApiError);
		// revoking other sessions issues this session a new cookie
		forwardAuthCookies(c, headers);
		return c.body(null, 204);
	});
