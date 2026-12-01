import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { designViewer } from "@/routes/v1/designs/viewer";
import { copyTemplate } from "@/services/certificate-template-service";
import { invalidateCertificateTemplateCache } from "./cache";
import type { certificateTemplatesApi } from "./index";
import {
	CertificateTemplateIdParamSchema,
	CertificateTemplateResponseSchema,
	CopyCertificateTemplateSchema,
} from "./schema";
import { toTemplateResponseWithDesigns } from "./serialize";

const copyRoute = createRoute({
	method: "post",
	tags: ["certificate-template"],
	summary: "Copy a certificate template",
	description:
		'Copies the details and designs. The body is optional; without a name the copy is "Copy of <name>", numbered if that is taken.',
	path: "/{id}/copy",
	middleware: [requirePermission("certificateTemplate", "create")] as const,
	request: {
		params: CertificateTemplateIdParamSchema,
		body: {
			description: "Optional name for the copy",
			content: { "application/json": { schema: CopyCertificateTemplateSchema } },
		},
	},
	responses: {
		201: {
			description: "The copy was created",
			content: { "application/json": { schema: CertificateTemplateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerCopyCertificateTemplate = (api: typeof certificateTemplatesApi) => {
	return api.openapi(copyRoute, async (c) => {
		const { id } = c.req.valid("param");
		const { name } = c.req.valid("json");
		const copy = await copyTemplate(id, designViewer(c), name);
		if (!copy) {
			throw new OpenStatusApiError({
				code: "NOT_FOUND",
				message: "Certificate template not found",
			});
		}
		await invalidateCertificateTemplateCache();
		return c.json(await toTemplateResponseWithDesigns(copy), 201);
	});
};
