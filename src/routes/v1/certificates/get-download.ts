import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById } from "@/repositories/certificate";
import { renderCertificate } from "@/services/certificate-render-service";
import type { certificatesApi } from "./index";
import { BinaryResponseSchema, CertificateIdParamSchema, DownloadQuerySchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["certificate"],
	summary: "Download a certificate",
	description:
		"The certificate rendered from the design as it was when issued, as a PDF or PNG attachment.",
	path: "/{id}/download",
	middleware: [requirePermission("certificate", "export")] as const,
	request: { params: CertificateIdParamSchema, query: DownloadQuerySchema },
	responses: {
		200: {
			description: "The certificate file",
			content: {
				"application/pdf": { schema: BinaryResponseSchema },
				"image/png": { schema: BinaryResponseSchema },
			},
		},
		...openApiErrorResponses,
	},
});

export const registerGetCertificateDownload = (api: typeof certificatesApi) =>
	api.openapi(route, async (c) => {
		const { format, dpi } = c.req.valid("query");
		const certificate = await findById(c.req.valid("param").id, c.get("workspace").id);
		if (!certificate) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Certificate not found" });
		}
		const file = await renderCertificate(certificate, format, Number(dpi));
		return c.body(new Uint8Array(file.bytes), 200, {
			"Content-Type": file.contentType,
			"Content-Disposition": `attachment; filename="${file.fileName}"`,
			"Cache-Control": "private, no-store",
		});
	});
