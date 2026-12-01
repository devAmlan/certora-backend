import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { designViewer } from "@/routes/v1/designs/viewer";
import { updateTemplate } from "@/services/certificate-template-service";
import { invalidateCertificateTemplateCache } from "./cache";
import type { certificateTemplatesApi } from "./index";
import {
	CertificateTemplateIdParamSchema,
	CertificateTemplateResponseSchema,
	PutCertificateTemplateDesignsSchema,
} from "./schema";
import { toTemplateResponseWithDesigns } from "./serialize";

const putDesignsRoute = createRoute({
	method: "put",
	tags: ["certificate-template"],
	summary: "Set a certificate template's designs",
	description:
		"Replaces the attached designs (the Attach design dialog). Private designs can't be attached (409).",
	path: "/{id}/designs",
	middleware: [requirePermission("certificateTemplate", "edit")] as const,
	request: {
		params: CertificateTemplateIdParamSchema,
		body: {
			description: "The designs to attach, in order",
			required: true,
			content: { "application/json": { schema: PutCertificateTemplateDesignsSchema } },
		},
	},
	responses: {
		200: {
			description: "The certificate template with its new designs",
			content: { "application/json": { schema: CertificateTemplateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPutCertificateTemplateDesigns = (api: typeof certificateTemplatesApi) => {
	return api.openapi(putDesignsRoute, async (c) => {
		const { id } = c.req.valid("param");
		const { designIds } = c.req.valid("json");
		const updated = await updateTemplate(id, designViewer(c), { designIds });
		if (!updated) {
			throw new OpenStatusApiError({
				code: "NOT_FOUND",
				message: "Certificate template not found",
			});
		}
		await invalidateCertificateTemplateCache();
		return c.json(await toTemplateResponseWithDesigns(updated), 200);
	});
};
