import { createRoute } from "@hono/zod-openapi";
import { auth } from "@/auth/auth";
import { forwardAuthCookies, toApiError, toPublicUser } from "@/auth/auth-helpers";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { ensureWorkspacesForUser } from "@/services/workspace-service";
import type { authApi } from "./index";
import { SignUpResponseSchema, SignUpSchema } from "./schema";

const signUpRoute = createRoute({
	method: "post",
	tags: ["auth"],
	summary: "Sign up",
	description:
		"Creates a user and their first workspace, then starts a session (sets the session cookie).",
	path: "/sign-up",
	request: {
		body: {
			description: "New account details",
			content: { "application/json": { schema: SignUpSchema } },
		},
	},
	responses: {
		201: {
			description: "Account created and signed in",
			content: { "application/json": { schema: SignUpResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostSignUp = (api: typeof authApi) => {
	return api.openapi(signUpRoute, async (c) => {
		const body = c.req.valid("json");

		const { headers, response } = await auth.api
			.signUpEmail({ body, headers: c.req.raw.headers, returnHeaders: true })
			.catch(toApiError);

		const [workspace] = await ensureWorkspacesForUser(response.user);
		if (!workspace) throw new Error("User has no workspace after sign-up");

		forwardAuthCookies(c, headers);
		return c.json({ user: toPublicUser(response.user), workspace }, 201);
	});
};
