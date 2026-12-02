import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById } from "@/repositories/certificate";
import { renderCertificate } from "@/services/certificate-render-service";
import type { certificatesApi } from "./index";
import { BinaryResponseSchema, CertificateIdParamSchema } from "./schema";

/** screen resolution: enough to read on the page, not a print-quality file */
const PREVIEW_DPI = 150;

const route = createRoute({
	method: "get",
	tags: ["certificate"],
	summary: "Preview a certificate",
	description:
		"The certificate as a 150 DPI PNG, shown inline, for anyone who can view certificates. Downloading the file (PDF or 300 DPI) is `/download`, which needs the export permission.",
	path: "/{id}/preview",
	middleware: [requirePermission("certificate", "view")] as const,
	request: { params: CertificateIdParamSchema },
	responses: {
		200: {
			description: "The certificate image",
			content: { "image/png": { schema: BinaryResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetCertificatePreview = (api: typeof certificatesApi) =>
	api.openapi(route, async (c) => {
		const certificate = await findById(c.req.valid("param").id, c.get("workspace").id);
		if (!certificate) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Certificate not found" });
		}
		const file = await renderCertificate(certificate, "png", PREVIEW_DPI);
		return c.body(new Uint8Array(file.bytes), 200, {
			"Content-Type": "image/png",
			"Content-Disposition": "inline",
			"Cache-Control": "private, no-store",
		});
	});
