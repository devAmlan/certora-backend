import { createRoute } from "@hono/zod-openapi";
import { auth } from "@/auth/auth";
import { forwardAuthCookies, toApiError, toPublicUser } from "@/auth/auth-helpers";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { ensureWorkspacesForUser } from "@/services/workspace-service";
import type { authApi } from "./index";
import { SignInResponseSchema, SignInSchema } from "./schema";

const signInRoute = createRoute({
	method: "post",
	tags: ["auth"],
	summary: "Sign in",
	description:
		"Starts a session (sets the session cookie). Wrong email and wrong password return the same 401.",
	path: "/sign-in",
	request: {
		body: {
			description: "Credentials",
			content: { "application/json": { schema: SignInSchema } },
		},
	},
	responses: {
		200: {
			description: "Signed in",
			content: { "application/json": { schema: SignInResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostSignIn = (api: typeof authApi) => {
	return api.openapi(signInRoute, async (c) => {
		const body = c.req.valid("json");

		const { headers, response } = await auth.api
			.signInEmail({ body, headers: c.req.raw.headers, returnHeaders: true })
			.catch(toApiError);

		const workspaces = await ensureWorkspacesForUser(response.user);

		forwardAuthCookies(c, headers);
		return c.json({ user: toPublicUser(response.user), workspaces }, 200);
	});
};
