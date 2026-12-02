import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { starterColumns } from "@/services/issuance-service";
import type { certificateTemplatesApi } from "./index";
import {
	CertificateTemplateIdParamSchema,
	StarterColumnsQuerySchema,
	StarterColumnsResponseSchema,
} from "./schema";

const route = createRoute({
	method: "get",
	tags: ["certificate-template"],
	summary: "Columns for issuing from a template",
	description:
		"The columns a new issuance starts with: recipient name and email plus the attached design's attributes. Used for the spreadsheet template, so it matches manual entry.",
	path: "/{id}/columns",
	middleware: [requirePermission("issuance", "create")] as const,
	request: { params: CertificateTemplateIdParamSchema, query: StarterColumnsQuerySchema },
	responses: {
		200: {
			description: "The columns",
			content: { "application/json": { schema: StarterColumnsResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetCertificateTemplateColumns = (api: typeof certificateTemplatesApi) =>
	api.openapi(route, async (c) => {
		const { id } = c.req.valid("param");
		const { designId } = c.req.valid("query");
		const attributes = await starterColumns(c.get("workspace").id, id, designId);
		return c.json(
			{
				columns: attributes.map((a) => ({
					title: a.label,
					attribute: a.placeholder,
					isRequired: a.isRequired,
				})),
			},
			200,
		);
	});
