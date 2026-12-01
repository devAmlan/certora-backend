import { createRoute, type z } from "@hono/zod-openapi";
import { redisCache } from "@/libs/cache";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { CACHE_STATUS_HEADER } from "@/middlewares/cache-status";
import { findAllTemplates } from "@/repositories/gallery";
import type { galleryApi } from "./index";
import { GalleryTemplateQuerySchema, PaginatedGalleryTemplateResponseSchema } from "./schema";
import { toGalleryTemplateResponse } from "./serialize";

const CACHE_TTL = 3600; // 1 hour: gallery content only changes when the seed script runs

type GalleryTemplateList = z.output<typeof PaginatedGalleryTemplateResponseSchema>;

const getAllTemplatesRoute = createRoute({
	method: "get",
	tags: ["gallery"],
	summary: "List gallery templates",
	description:
		"Ready-made designs to start from, with documents so clients can render thumbnails. Global content, the same for every workspace.",
	path: "/templates",
	request: { query: GalleryTemplateQuerySchema },
	responses: {
		200: {
			description: "A page of gallery templates",
			content: { "application/json": { schema: PaginatedGalleryTemplateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetAllGalleryTemplates = (api: typeof galleryApi) => {
	return api.openapi(getAllTemplatesRoute, async (c) => {
		const query = c.req.valid("query");

		// global content: no tenant in the key
		const cacheKey = redisCache.generateCacheKey("GET", c.req.path, query);
		try {
			const cached = await redisCache.get<GalleryTemplateList>(cacheKey);
			if (cached) {
				c.header(CACHE_STATUS_HEADER, "HIT");
				return c.json(cached, 200);
			}
		} catch (err) {
			console.error("❌ [gallery] cache read failed:", err instanceof Error ? err.message : err);
		}

		const { data, total } = await findAllTemplates(query);
		const body: GalleryTemplateList = {
			data: data.map(toGalleryTemplateResponse),
			pagination: { limit: query.limit, offset: query.offset, total },
		};

		try {
			await redisCache.set(cacheKey, body, CACHE_TTL);
		} catch (err) {
			console.error("❌ [gallery] cache write failed:", err instanceof Error ? err.message : err);
		}
		return c.json(body, 200);
	});
};
