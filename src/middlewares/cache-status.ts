import { createMiddleware } from "hono/factory";
import type { HonoEnv } from "@/libs/types/hono-types";

export const CACHE_STATUS_HEADER = "X-Cache-Status";

/** Sets `X-Cache-Status: MISS` by default; a handler serving from cache overrides it with `HIT`. */
export const cacheStatusMiddleware = createMiddleware<HonoEnv>(async (c, next) => {
	c.header(CACHE_STATUS_HEADER, "MISS");
	await next();
});
