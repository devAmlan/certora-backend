import { createRoute } from "@hono/zod-openapi";
import { auth } from "@/auth/auth";
import { forwardAuthCookies, toApiError } from "@/auth/auth-helpers";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import type { authApi } from "./index";

const signOutRoute = createRoute({
	method: "post",
	tags: ["auth"],
	summary: "Sign out",
	description:
		"Ends the current session and clears the session cookie. Succeeds even when not signed in.",
	path: "/sign-out",
	request: {},
	responses: {
		204: { description: "Signed out" },
		...openApiErrorResponses,
	},
});

export const registerPostSignOut = (api: typeof authApi) => {
	return api.openapi(signOutRoute, async (c) => {
		const { headers } = await auth.api
			.signOut({ headers: c.req.raw.headers, returnHeaders: true })
			.catch(toApiError);

		forwardAuthCookies(c, headers);
		return c.body(null, 204);
	});
};
