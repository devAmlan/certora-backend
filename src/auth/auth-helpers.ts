import { APIError } from "better-auth/api";
import type { Context } from "hono";
import { OpenStatusApiError } from "@/libs/errors/main-util";

/** Copies every Set-Cookie header from a better-auth response onto the Hono response. */
export function forwardAuthCookies(c: Context, headers: Headers): void {
	for (const cookie of headers.getSetCookie()) {
		c.header("Set-Cookie", cookie, { append: true });
	}
}

/**
 * Converts a better-auth APIError into an OpenStatusApiError with our error codes.
 * Anything else is rethrown unchanged.
 */
export function toApiError(err: unknown): never {
	if (!(err instanceof APIError)) throw err;

	const authCode = typeof err.body?.code === "string" ? err.body.code : "";
	const message = err.body?.message ?? err.message;

	if (authCode.startsWith("USER_ALREADY_EXISTS")) {
		throw new OpenStatusApiError({ code: "CONFLICT", message: "Email is already registered" });
	}
	if (err.statusCode === 401 || authCode === "INVALID_EMAIL_OR_PASSWORD") {
		throw new OpenStatusApiError({ code: "UNAUTHORIZED", message: "Invalid email or password" });
	}
	if (err.statusCode === 403) {
		throw new OpenStatusApiError({ code: "FORBIDDEN", message });
	}
	if (err.statusCode === 429) {
		throw new OpenStatusApiError({ code: "TOO_MANY_REQUESTS", message });
	}
	if (err.statusCode >= 400 && err.statusCode < 500) {
		throw new OpenStatusApiError({ code: "BAD_REQUEST", message });
	}
	throw err;
}

/** Public user fields returned by the API. */
export function toPublicUser(user: { id: string; name: string; email: string; createdAt: Date }) {
	return {
		id: user.id,
		name: user.name,
		email: user.email,
		createdAt: user.createdAt.toISOString(),
	};
}
