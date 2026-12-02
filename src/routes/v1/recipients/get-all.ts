import { createRoute, type z } from "@hono/zod-openapi";
import { redisCache } from "@/libs/cache";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { CACHE_STATUS_HEADER } from "@/middlewares/cache-status";
import { requirePermission } from "@/middlewares/rbac";
import type { CertificateStatus } from "@/repositories/certificate";
import { findAll } from "@/repositories/recipient";
import type { recipientsApi } from "./index";
import { PaginatedRecipientResponseSchema, RecipientQuerySchema } from "./schema";
import { toRecipientResponse } from "./serialize";

const CACHE_TTL = 180; // 3 minutes
const DAY_MS = 24 * 60 * 60 * 1000;

type RecipientList = z.output<typeof PaginatedRecipientResponseSchema>;

const route = createRoute({
	method: "get",
	tags: ["recipient"],
	summary: "List recipients",
	description:
		"Certificate filters keep recipients with at least one live certificate matching all of them.",
	path: "/",
	middleware: [requirePermission("recipient", "view")] as const,
	request: { query: RecipientQuerySchema },
	responses: {
		200: {
			description: "A page of recipients",
			content: { "application/json": { schema: PaginatedRecipientResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetAllRecipients = (api: typeof recipientsApi) =>
	api.openapi(route, async (c) => {
		const query = c.req.valid("query");
		const workspaceId = c.get("workspace").id;

		const cacheKey = redisCache.generateCacheKey("GET", c.req.path, { ...query, workspaceId });
		try {
			const cached = await redisCache.get<RecipientList>(cacheKey);
			if (cached) {
				c.header(CACHE_STATUS_HEADER, "HIT");
				return c.json(cached, 200);
			}
		} catch (err) {
			console.error("❌ [recipients] cache read failed:", err instanceof Error ? err.message : err);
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
			certificateTemplateIds: query.certificateTemplateId?.toLowerCase().split(","),
			certificateTemplateIdsNot: query.certificateTemplateIdNot?.toLowerCase().split(","),
			statuses: query.status?.split(",") as CertificateStatus[] | undefined,
			statusesNot: query.statusNot?.split(",") as CertificateStatus[] | undefined,
			issueDateFrom: query.issueDateFrom,
			issueDateTo: query.issueDateTo,
		});
		const body: RecipientList = {
			data: data.map(toRecipientResponse),
			pagination: { limit: query.limit, offset: query.offset, total },
		};

		try {
			await redisCache.set(cacheKey, body, CACHE_TTL);
		} catch (err) {
			console.error(
				"❌ [recipients] cache write failed:",
				err instanceof Error ? err.message : err,
			);
		}
		return c.json(body, 200);
	});
