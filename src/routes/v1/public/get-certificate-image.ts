import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { rateLimit } from "@/middlewares/rate-limit";
import { renderCertificate } from "@/services/certificate-render-service";
import { issuedCertificateOr404 } from "./certificate-lookup";
import type { publicApi } from "./index";
import { BinaryResponseSchema, CertificateCodeParamSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["public"],
	summary: "Certificate image",
	description: "PNG (150 dpi) shown on the verification page. Rate limited per IP.",
	path: "/certificates/{code}/image",
	middleware: [rateLimit("public-certificate-render", 30, 60)] as const,
	request: { params: CertificateCodeParamSchema },
	responses: {
		200: { description: "The PNG", content: { "image/png": { schema: BinaryResponseSchema } } },
		...openApiErrorResponses,
	},
});

export const registerGetPublicCertificateImage = (api: typeof publicApi) =>
	api.openapi(route, async (c) => {
		const certificate = await issuedCertificateOr404(c.req.valid("param").code);
		const file = await renderCertificate(certificate, "png", 150);
		return c.body(new Uint8Array(file.bytes), 200, {
			"Content-Type": file.contentType,
			// short: a deleted certificate should stop showing soon
			"Cache-Control": "public, max-age=300",
			"Cross-Origin-Resource-Policy": "cross-origin",
		});
	});
