import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { archive } from "@/repositories/certificate-template";
import { invalidateCertificateTemplateCache } from "./cache";
import type { certificateTemplatesApi } from "./index";
import { CertificateTemplateIdParamSchema } from "./schema";

const deleteRoute = createRoute({
	method: "delete",
	tags: ["certificate-template"],
	summary: "Delete a certificate template",
	description:
		"Archives the template; its designs stay. Owners and admins only. (Once certificates exist, templates with issued certificates return 409.)",
	path: "/{id}",
	middleware: [requirePermission("certificateTemplate", "delete")] as const,
	request: { params: CertificateTemplateIdParamSchema },
	responses: {
		204: { description: "The certificate template was archived" },
		...openApiErrorResponses,
	},
});

export const registerDeleteCertificateTemplate = (api: typeof certificateTemplatesApi) => {
	return api.openapi(deleteRoute, async (c) => {
		const { id } = c.req.valid("param");
		const archived = await archive(id, c.get("workspace").id);
		if (!archived) {
			throw new OpenStatusApiError({
				code: "NOT_FOUND",
				message: "Certificate template not found",
			});
		}
		await invalidateCertificateTemplateCache();
		return c.body(null, 204);
	});
};
