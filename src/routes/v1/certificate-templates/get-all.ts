import { createRoute, type z } from "@hono/zod-openapi";
import { redisCache } from "@/libs/cache";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { CACHE_STATUS_HEADER } from "@/middlewares/cache-status";
import { requirePermission } from "@/middlewares/rbac";
import { findAll } from "@/repositories/certificate-template";
import type { certificateTemplatesApi } from "./index";
import {
	CertificateTemplateQuerySchema,
	PaginatedCertificateTemplateResponseSchema,
} from "./schema";
import { toTemplateResponses } from "./serialize";

const CACHE_TTL = 180; // 3 minutes
const DAY_MS = 24 * 60 * 60 * 1000;

type TemplateList = z.output<typeof PaginatedCertificateTemplateResponseSchema>;

const getAllRoute = createRoute({
	method: "get",
	tags: ["certificate-template"],
	summary: "List certificate templates",
	path: "/",
	middleware: [requirePermission("certificateTemplate", "view")] as const,
	request: { query: CertificateTemplateQuerySchema },
	responses: {
		200: {
			description: "A page of certificate templates",
			content: { "application/json": { schema: PaginatedCertificateTemplateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

const splitIds = (value?: string) => value?.toLowerCase().split(",");

export const registerGetAllCertificateTemplates = (api: typeof certificateTemplatesApi) => {
	return api.openapi(getAllRoute, async (c) => {
		const query = c.req.valid("query");
		const workspaceId = c.get("workspace").id;

		const cacheKey = redisCache.generateCacheKey("GET", c.req.path, { ...query, workspaceId });
		try {
			const cached = await redisCache.get<TemplateList>(cacheKey);
			if (cached) {
				c.header(CACHE_STATUS_HEADER, "HIT");
				return c.json(cached, 200);
			}
		} catch (err) {
			console.error(
				"❌ [certificate-templates] cache read failed:",
				err instanceof Error ? err.message : err,
			);
		}

		const { data, total } = await findAll(workspaceId, {
			limit: query.limit,
			offset: query.offset,
			sort: query.sort,
			search: query.search,
			createdFrom: query.createdAtFrom ? new Date(query.createdAtFrom) : undefined,
			createdBefore: query.createdAtTo
				? new Date(Date.parse(query.createdAtTo) + DAY_MS)
				: undefined,
			designIds: splitIds(query.designId),
			designIdsNot: splitIds(query.designIdNot),
		});
		const body: TemplateList = {
			data: await toTemplateResponses(data),
			pagination: { limit: query.limit, offset: query.offset, total },
		};

		try {
			await redisCache.set(cacheKey, body, CACHE_TTL);
		} catch (err) {
			console.error(
				"❌ [certificate-templates] cache write failed:",
				err instanceof Error ? err.message : err,
			);
		}
		return c.json(body, 200);
	});
};
