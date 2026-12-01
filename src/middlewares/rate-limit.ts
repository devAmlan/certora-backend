import { getConnInfo } from "@hono/node-server/conninfo";
import type { MiddlewareHandler } from "hono";
import { redis } from "@/libs/cache";
import { OpenStatusApiError } from "@/libs/errors/main-util";

/** Behind a reverse proxy (Nginx) the client IP is the first X-Forwarded-For entry. */
const TRUST_PROXY = process.env.TRUST_PROXY?.toLowerCase() === "true";

function clientIp(c: Parameters<MiddlewareHandler>[0]): string {
	if (TRUST_PROXY) {
		const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
		if (forwarded) return forwarded;
	}
	try {
		return getConnInfo(c).remote.address ?? "unknown";
	} catch {
		// not running on the Node adaptor (e.g. app.request in tests)
		return "unknown";
	}
}

/**
 * Fixed-window rate limit per client IP, counted in Redis under `RATE:<name>:<ip>:<window>`.
 * Throws `TOO_MANY_REQUESTS` past `limit` requests per `windowSeconds`. Fails open: if Redis is
 * down, requests go through.
 */
export function rateLimit(name: string, limit: number, windowSeconds: number): MiddlewareHandler {
	return async (c, next) => {
		const window = Math.floor(Date.now() / 1000 / windowSeconds);
		const key = `RATE:${name}:${clientIp(c)}:${window}`;
		let count = 0;
		try {
			const [[, incremented]] = (await redis
				.multi()
				.incr(key)
				.expire(key, windowSeconds)
				.exec()) as [[Error | null, number]];
			count = Number(incremented);
		} catch (err) {
			console.error(`❌ [rate-limit] ${name}:`, err instanceof Error ? err.message : err);
		}
		if (count > limit) {
			c.header("Retry-After", String(windowSeconds));
			throw new OpenStatusApiError({
				code: "TOO_MANY_REQUESTS",
				message: "Too many requests. Please wait a minute and try again.",
			});
		}
		await next();
	};
}
