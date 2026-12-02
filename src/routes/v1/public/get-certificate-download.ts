import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { rateLimit } from "@/middlewares/rate-limit";
import { create as recordEvent } from "@/repositories/certificate-event";
import { announceDownload } from "@/services/activity-service";
import { renderCertificate } from "@/services/certificate-render-service";
import { issuedCertificateOr404 } from "./certificate-lookup";
import type { publicApi } from "./index";
import {
	BinaryResponseSchema,
	CertificateCodeParamSchema,
	PublicDownloadQuerySchema,
} from "./schema";

const route = createRoute({
	method: "get",
	tags: ["public"],
	summary: "Download a certificate",
	description: "The certificate as a PDF or 300 dpi PNG attachment. Rate limited per IP.",
	path: "/certificates/{code}/download",
	middleware: [rateLimit("public-certificate-render", 30, 60)] as const,
	request: { params: CertificateCodeParamSchema, query: PublicDownloadQuerySchema },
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

export const registerGetPublicCertificateDownload = (api: typeof publicApi) =>
	api.openapi(route, async (c) => {
		const certificate = await issuedCertificateOr404(c.req.valid("param").code);
		const { format } = c.req.valid("query");
		const file = await renderCertificate(certificate, format, 300);
		// recipient engagement for the dashboard; a failed write must not fail the download
		await recordEvent({
			workspaceId: certificate.workspaceId,
			certificateId: certificate.id,
			type: "downloaded",
			format,
		}).then(
			() => announceDownload(certificate.workspaceId),
			(err: unknown) =>
				console.error(
					"❌ [public] download event not recorded:",
					err instanceof Error ? err.message : err,
				),
		);
		return c.body(new Uint8Array(file.bytes), 200, {
			"Content-Type": file.contentType,
			"Content-Disposition": `attachment; filename="${file.fileName}"`,
			"Cache-Control": "public, max-age=300",
		});
	});
