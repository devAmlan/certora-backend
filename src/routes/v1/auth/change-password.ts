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
		"Changes the signed-in user's password and signs them out everywhere, including this session (the session cookie is cleared), so they sign in again with the new password. 400: the current password is wrong.",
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

/**
 * Changes the password, then ends every session of the user (this one included) and clears the
 * cookie. The current session is kept alive through the change so the revoke and sign-out can
 * authenticate with it.
 */
export const registerPostChangePassword = (api: typeof authApi) =>
	api.openapi(route, async (c) => {
		const body = c.req.valid("json");
		const requestHeaders = c.req.raw.headers;
		await auth.api
			.changePassword({ body: { ...body, revokeOtherSessions: false }, headers: requestHeaders })
			.catch(toApiError);
		await auth.api.revokeSessions({ headers: requestHeaders }).catch(toApiError);
		const { headers } = await auth.api
			.signOut({ headers: requestHeaders, returnHeaders: true })
			.catch(toApiError);
		forwardAuthCookies(c, headers);
		return c.body(null, 204);
	});
