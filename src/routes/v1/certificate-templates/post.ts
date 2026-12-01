import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { designViewer } from "@/routes/v1/designs/viewer";
import { createTemplate } from "@/services/certificate-template-service";
import { invalidateCertificateTemplateCache } from "./cache";
import type { certificateTemplatesApi } from "./index";
import { CertificateTemplateResponseSchema, CertificateTemplateSchema } from "./schema";
import { toTemplateResponseWithDesigns } from "./serialize";

const postRoute = createRoute({
	method: "post",
	tags: ["certificate-template"],
	summary: "Create a certificate template",
	description:
		"Designs must exist in the workspace and be public. 404: unknown design. 409: name taken, or a design is private.",
	path: "/",
	middleware: [requirePermission("certificateTemplate", "create")] as const,
	request: {
		body: {
			description: "The new certificate template",
			required: true,
			content: { "application/json": { schema: CertificateTemplateSchema } },
		},
	},
	responses: {
		201: {
			description: "The certificate template was created",
			content: { "application/json": { schema: CertificateTemplateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostCertificateTemplate = (api: typeof certificateTemplatesApi) => {
	return api.openapi(postRoute, async (c) => {
		const template = await createTemplate(designViewer(c), c.req.valid("json"));
		await invalidateCertificateTemplateCache();
		return c.json(await toTemplateResponseWithDesigns(template), 201);
	});
};
