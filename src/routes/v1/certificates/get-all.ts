import { createRoute, type z } from "@hono/zod-openapi";
import { redisCache } from "@/libs/cache";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { CACHE_STATUS_HEADER } from "@/middlewares/cache-status";
import { requirePermission } from "@/middlewares/rbac";
import { type CertificateStatus, findAllWithDrafts } from "@/repositories/certificate";
import type { certificatesApi } from "./index";
import { CertificateQuerySchema, PaginatedCertificateResponseSchema } from "./schema";
import { toListItemResponse } from "./serialize";

const CACHE_TTL = 180; // 3 minutes

type CertificateList = z.output<typeof PaginatedCertificateResponseSchema>;

const route = createRoute({
	method: "get",
	tags: ["certificate"],
	summary: "List certificates",
	description:
		"Certificates, with the recipients of unfinished draft issuances mixed in as `draft` rows (`issuanceId` set). Drafts are left out when filtering by another status, by issue date or by recipient.",
	path: "/",
	middleware: [requirePermission("certificate", "view")] as const,
	request: { query: CertificateQuerySchema },
	responses: {
		200: {
			description: "A page of certificates",
			content: { "application/json": { schema: PaginatedCertificateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

const split = (value?: string) => value?.toLowerCase().split(",");
const splitStatuses = (value?: string) => value?.split(",") as CertificateStatus[] | undefined;

export const registerGetAllCertificates = (api: typeof certificatesApi) =>
	api.openapi(route, async (c) => {
		const query = c.req.valid("query");
		const workspaceId = c.get("workspace").id;

		const cacheKey = redisCache.generateCacheKey("GET", c.req.path, {
			...query,
			attribute: query.attribute && JSON.stringify(query.attribute),
			attributeNot: query.attributeNot && JSON.stringify(query.attributeNot),
			workspaceId,
		});
		try {
			const cached = await redisCache.get<CertificateList>(cacheKey);
			if (cached) {
				c.header(CACHE_STATUS_HEADER, "HIT");
				return c.json(cached, 200);
			}
		} catch (err) {
			console.error(
				"❌ [certificates] cache read failed:",
				err instanceof Error ? err.message : err,
			);
		}

		const { data, total } = await findAllWithDrafts(workspaceId, {
			limit: query.limit,
			offset: query.offset,
			sort: query.sort,
			search: query.search,
			certificateTemplateIds: split(query.certificateTemplateId),
			certificateTemplateIdsNot: split(query.certificateTemplateIdNot),
			statuses: splitStatuses(query.status),
			statusesNot: splitStatuses(query.statusNot),
			attributes: query.attribute,
			attributesNot: query.attributeNot,
			issueDateFrom: query.issueDateFrom,
			issueDateTo: query.issueDateTo,
			recipientId: query.recipientId,
		});
		const body: CertificateList = {
			data: data.map(toListItemResponse),
			pagination: { limit: query.limit, offset: query.offset, total },
		};

		try {
			await redisCache.set(cacheKey, body, CACHE_TTL);
		} catch (err) {
			console.error(
				"❌ [certificates] cache write failed:",
				err instanceof Error ? err.message : err,
			);
		}
		return c.json(body, 200);
	});
