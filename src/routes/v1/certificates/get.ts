import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findById } from "@/repositories/certificate";
import type { certificatesApi } from "./index";
import { CertificateIdParamSchema, CertificateResponseSchema } from "./schema";
import { toCertificateResponse } from "./serialize";

const route = createRoute({
	method: "get",
	tags: ["certificate"],
	summary: "Get a certificate",
	path: "/{id}",
	middleware: [requirePermission("certificate", "view")] as const,
	request: { params: CertificateIdParamSchema },
	responses: {
		200: {
			description: "The certificate",
			content: { "application/json": { schema: CertificateResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerGetCertificate = (api: typeof certificatesApi) =>
	api.openapi(route, async (c) => {
		const row = await findById(c.req.valid("param").id, c.get("workspace").id);
		if (!row) throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Certificate not found" });
		return c.json(toCertificateResponse(row), 200);
	});
