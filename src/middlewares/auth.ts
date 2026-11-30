import { createMiddleware } from "hono/factory";
import { auth } from "@/auth/auth";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import type { HonoEnv } from "@/libs/types/hono-types";

/** Requires a valid better-auth session; sets `user` and `session` on the context. */
export const authMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
	const result = await auth.api.getSession({ headers: c.req.raw.headers });
	if (!result) {
		throw new OpenStatusApiError({ code: "UNAUTHORIZED", message: "Sign in to continue" });
	}
	c.set("user", result.user);
	c.set("session", result.session);
	await next();
});

/** Like `authMiddleware` but never rejects; `user`/`session` are only set when signed in. */
export const optionalAuthMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
	const result = await auth.api.getSession({ headers: c.req.raw.headers });
	if (result) {
		c.set("user", result.user);
		c.set("session", result.session);
	}
	await next();
});
