import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById } from "@/repositories/certificate-template";
import type { certificateTemplatesApi } from "./index";
import { CertificateTemplateIdParamSchema, CertificateTemplateResponseSchema } from "./schema";
import { toTemplateResponseWithDesigns } from "./serialize";

const getRoute = createRoute({
	method: "get",
	tags: ["certificate-template"],
	summary: "Get a certificate template",
	path: "/{id}",
	middleware: [requirePermission("certificateTemplate", "view")] as const,
	request: { params: CertificateTemplateIdParamSchema },
	responses: {
		200: {
			description: "The certificate template",
			content: { "application/json": { schema: CertificateTemplateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetCertificateTemplate = (api: typeof certificateTemplatesApi) => {
	return api.openapi(getRoute, async (c) => {
		const { id } = c.req.valid("param");
		const row = await findById(id, c.get("workspace").id);
		if (!row) {
			throw new OpenStatusApiError({
				code: "NOT_FOUND",
				message: "Certificate template not found",
			});
		}
		return c.json(await toTemplateResponseWithDesigns(row), 200);
	});
};
