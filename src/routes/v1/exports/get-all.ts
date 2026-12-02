import { createRoute, type z } from "@hono/zod-openapi";
import { redisCache } from "@/libs/cache";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { CACHE_STATUS_HEADER } from "@/middlewares/cache-status";
import { requirePermission } from "@/middlewares/rbac";
import { EXPORT_RETENTION_DAYS, findAll } from "@/repositories/data-export";
import type { exportsApi } from "./index";
import { ExportQuerySchema, PaginatedExportResponseSchema } from "./schema";
import { toExportResponse } from "./serialize";

const CACHE_TTL = 60; // 1 minute: entries expire on their own, so keep the list fresh

type ExportList = z.output<typeof PaginatedExportResponseSchema>;

const route = createRoute({
	method: "get",
	tags: ["export"],
	summary: "Export History",
	description: `The caller's own exports in the active workspace from the last ${EXPORT_RETENTION_DAYS} days.`,
	path: "/",
	middleware: [requirePermission("export", "view")] as const,
	request: { query: ExportQuerySchema },
	responses: {
		200: {
			description: "A page of exports",
			content: { "application/json": { schema: PaginatedExportResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetAllExports = (api: typeof exportsApi) =>
	api.openapi(route, async (c) => {
		const query = c.req.valid("query");
		const workspaceId = c.get("workspace").id;
		const userId = c.get("user").id;

		const cacheKey = redisCache.generateCacheKey("GET", c.req.path, {
			...query,
			workspaceId,
			userId,
		});
		try {
			const cached = await redisCache.get<ExportList>(cacheKey);
			if (cached) {
				c.header(CACHE_STATUS_HEADER, "HIT");
				return c.json(cached, 200);
			}
		} catch (err) {
			console.error("❌ [exports] cache read failed:", err instanceof Error ? err.message : err);
		}

		const { data, total } = await findAll({ workspaceId, userId, ...query });
		const body: ExportList = {
			data: data.map(toExportResponse),
			pagination: { limit: query.limit, offset: query.offset, total },
		};

		try {
			await redisCache.set(cacheKey, body, CACHE_TTL);
		} catch (err) {
			console.error("❌ [exports] cache write failed:", err instanceof Error ? err.message : err);
		}
		return c.json(body, 200);
	});
