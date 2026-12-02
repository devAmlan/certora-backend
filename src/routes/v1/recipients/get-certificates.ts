import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { type CertificateStatus, findAll } from "@/repositories/certificate";
import { findById } from "@/repositories/recipient";
import { PaginatedCertificateResponseSchema } from "@/routes/v1/certificates/schema";
import { toCertificateListItem } from "@/routes/v1/certificates/serialize";
import type { recipientsApi } from "./index";
import { RecipientCertificatesQuerySchema, RecipientIdParamSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["recipient"],
	summary: "A recipient's certificates",
	description: "Same query and response as GET /v1/certificates, scoped to the recipient.",
	path: "/{id}/certificates",
	middleware: [
		requirePermission("recipient", "view"),
		requirePermission("certificate", "view"),
	] as const,
	request: { params: RecipientIdParamSchema, query: RecipientCertificatesQuerySchema },
	responses: {
		200: {
			description: "A page of the recipient's certificates",
			content: { "application/json": { schema: PaginatedCertificateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

const split = (value?: string) => value?.toLowerCase().split(",");
const splitStatuses = (value?: string) => value?.split(",") as CertificateStatus[] | undefined;

export const registerGetRecipientCertificates = (api: typeof recipientsApi) =>
	api.openapi(route, async (c) => {
		const { id } = c.req.valid("param");
		const query = c.req.valid("query");
		const workspaceId = c.get("workspace").id;
		if (!(await findById(id, workspaceId))) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Recipient not found" });
		}
		const { data, total } = await findAll(workspaceId, {
			limit: query.limit,
			offset: query.offset,
			sort: query.sort,
			search: query.search,
			certificateTemplateIds: split(query.certificateTemplateId),
			certificateTemplateIdsNot: split(query.certificateTemplateIdNot),
			statuses: splitStatuses(query.status),
			statusesNot: splitStatuses(query.statusNot),
			issueDateFrom: query.issueDateFrom,
			issueDateTo: query.issueDateTo,
			recipientId: id,
		});
		return c.json(
			{
				data: data.map(toCertificateListItem),
				pagination: { limit: query.limit, offset: query.offset, total },
			},
			200,
		);
	});
