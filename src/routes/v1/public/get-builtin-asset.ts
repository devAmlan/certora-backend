import { createRoute } from "@hono/zod-openapi";
import { redisCache } from "@/libs/cache";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { getTextObject } from "@/libs/s3";
import type { publicApi } from "./index";
import { BuiltinAssetParamSchema, SvgResponseSchema } from "./schema";

const CACHE_TTL = 3600; // 1 hour in Redis
/** browsers keep artwork for a day, like the CDN headers the seed sets */
const BROWSER_CACHE = "public, max-age=86400";
/** Served from the API origin, so lock the SVG down if someone opens it directly. */
const SVG_HEADERS = {
	"Content-Type": "image/svg+xml",
	"Cache-Control": BROWSER_CACHE,
	"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
	"X-Content-Type-Options": "nosniff",
	"Cross-Origin-Resource-Policy": "cross-origin",
};

export const BUILTIN_ASSET_CACHE_PREFIX = "ASSET:builtin/";

const getBuiltinAssetRoute = createRoute({
	method: "get",
	tags: ["public"],
	summary: "Get a built-in asset",
	description:
		"Gallery artwork referenced as `builtin:<name>` in design documents, read from the private assets bucket. Public; cached.",
	path: "/assets/builtin/{file}",
	request: { params: BuiltinAssetParamSchema },
	responses: {
		200: { description: "The SVG", content: { "image/svg+xml": { schema: SvgResponseSchema } } },
		...openApiErrorResponses,
	},
});

export const registerGetBuiltinAsset = (api: typeof publicApi) => {
	return api.openapi(getBuiltinAssetRoute, async (c) => {
		const { file } = c.req.valid("param");
		const cacheKey = `${BUILTIN_ASSET_CACHE_PREFIX}${file}`;

		try {
			const cached = await redisCache.get<string>(cacheKey);
			if (cached !== null) return c.body(cached, 200, { ...SVG_HEADERS, "X-Cache-Status": "HIT" });
		} catch (err) {
			console.error("❌ [assets] cache read failed:", err instanceof Error ? err.message : err);
		}

		const object = await getTextObject(`builtin/${file}`);
		if (object?.contentType !== "image/svg+xml") {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Asset not found" });
		}

		try {
			await redisCache.set(cacheKey, object.body, CACHE_TTL);
		} catch (err) {
			console.error("❌ [assets] cache write failed:", err instanceof Error ? err.message : err);
		}
		return c.body(object.body, 200, { ...SVG_HEADERS, "X-Cache-Status": "MISS" });
	});
};
