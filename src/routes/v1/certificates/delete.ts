import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { publishWorkspaceEvent } from "@/libs/events";
import { requirePermission } from "@/middlewares/rbac";
import { archiveMany } from "@/repositories/certificate";
import { invalidateCertificateCache } from "./cache";
import type { certificatesApi } from "./index";
import { CertificateIdParamSchema } from "./schema";

const route = createRoute({
	method: "delete",
	tags: ["certificate"],
	summary: "Delete a certificate",
	description:
		"Archives the certificate: it disappears from lists and its verification page stops working. It still counts toward the plan's certificate usage. Owners and admins only.",
	path: "/{id}",
	middleware: [requirePermission("certificate", "delete")] as const,
	request: { params: CertificateIdParamSchema },
	responses: {
		204: { description: "The certificate was archived" },
		...openApiErrorResponses,
	},
});

export const registerDeleteCertificate = (api: typeof certificatesApi) =>
	api.openapi(route, async (c) => {
		const archived = await archiveMany([c.req.valid("param").id], c.get("workspace").id);
		if (archived === 0) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Certificate not found" });
		}
		await invalidateCertificateCache();
		await publishWorkspaceEvent(c.get("workspace").id, {
			type: "certificates.changed",
			reason: "deleted",
			count: 1,
			actorId: c.get("user").id,
		});
		return c.body(null, 204);
	});
