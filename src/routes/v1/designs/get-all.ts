import { createRoute, type z } from "@hono/zod-openapi";
import { redisCache } from "@/libs/cache";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { CACHE_STATUS_HEADER } from "@/middlewares/cache-status";
import { requirePermission } from "@/middlewares/rbac";
import { type DesignKind, findAll } from "@/repositories/design";
import type { designsApi } from "./index";
import { DesignQuerySchema, PaginatedDesignResponseSchema } from "./schema";
import { toDesignSummary } from "./serialize";

const CACHE_TTL = 180; // 3 minutes
const DAY_MS = 24 * 60 * 60 * 1000;

type DesignList = z.output<typeof PaginatedDesignResponseSchema>;

const getAllRoute = createRoute({
	method: "get",
	tags: ["design"],
	summary: "List designs",
	description:
		"Designs in the active workspace, without documents. Other members' private designs are not included.",
	path: "/",
	middleware: [requirePermission("design", "view")] as const,
	request: { query: DesignQuerySchema },
	responses: {
		200: {
			description: "A page of designs",
			content: { "application/json": { schema: PaginatedDesignResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

const splitKinds = (value?: string) => value?.split(",") as DesignKind[] | undefined;

export const registerGetAllDesigns = (api: typeof designsApi) => {
	return api.openapi(getAllRoute, async (c) => {
		const query = c.req.valid("query");
		const viewer = { workspaceId: c.get("workspace").id, userId: c.get("user").id };

		// Visibility depends on the caller (private designs), so the key includes the user too.
		const cacheKey = redisCache.generateCacheKey("GET", c.req.path, { ...query, ...viewer });
		try {
			const cached = await redisCache.get<DesignList>(cacheKey);
			if (cached) {
				c.header(CACHE_STATUS_HEADER, "HIT");
				return c.json(cached, 200);
			}
		} catch (err) {
			console.error("❌ [designs] cache read failed:", err instanceof Error ? err.message : err);
		}

		const { data, total } = await findAll(viewer, {
			limit: query.limit,
			offset: query.offset,
			sort: query.sort,
			search: query.search,
			kinds: splitKinds(query.kind),
			kindsNot: splitKinds(query.kindNot),
			createdFrom: query.createdAtFrom ? new Date(query.createdAtFrom) : undefined,
			createdBefore: query.createdAtTo
				? new Date(Date.parse(query.createdAtTo) + DAY_MS)
				: undefined,
			usedInTemplate:
				query.usedInTemplate === undefined ? undefined : query.usedInTemplate === "true",
		});
		const body: DesignList = {
			data: data.map(toDesignSummary),
			pagination: { limit: query.limit, offset: query.offset, total },
		};

		try {
			await redisCache.set(cacheKey, body, CACHE_TTL);
		} catch (err) {
			console.error("❌ [designs] cache write failed:", err instanceof Error ? err.message : err);
		}
		return c.json(body, 200);
	});
};
