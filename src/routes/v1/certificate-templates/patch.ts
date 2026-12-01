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
	PatchCertificateTemplateSchema,
} from "./schema";
import { toTemplateResponseWithDesigns } from "./serialize";

const patchRoute = createRoute({
	method: "patch",
	tags: ["certificate-template"],
	summary: "Update a certificate template",
	description: "Only the fields provided change; `designIds` replaces the attached designs.",
	path: "/{id}",
	middleware: [requirePermission("certificateTemplate", "edit")] as const,
	request: {
		params: CertificateTemplateIdParamSchema,
		body: {
			description: "Fields to update",
			required: true,
			content: { "application/json": { schema: PatchCertificateTemplateSchema } },
		},
	},
	responses: {
		200: {
			description: "The certificate template was updated",
			content: { "application/json": { schema: CertificateTemplateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPatchCertificateTemplate = (api: typeof certificateTemplatesApi) => {
	return api.openapi(patchRoute, async (c) => {
		const { id } = c.req.valid("param");
		const updated = await updateTemplate(id, designViewer(c), c.req.valid("json"));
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
