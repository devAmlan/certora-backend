import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { publishWorkspaceEvent } from "@/libs/events";
import { requirePermission } from "@/middlewares/rbac";
import { archiveMany } from "@/repositories/certificate";
import { invalidateCertificateCache } from "./cache";
import type { certificatesApi } from "./index";
import { BulkDeleteCertificatesSchema, BulkDeleteResponseSchema } from "./schema";

const route = createRoute({
	method: "post",
	tags: ["certificate"],
	summary: "Delete certificates",
	description:
		"Archives up to 1000 certificates in one request. Ids that don't exist in the workspace or are already deleted are skipped. Owners and admins only.",
	path: "/bulk-delete",
	middleware: [requirePermission("certificate", "delete")] as const,
	request: {
		body: {
			description: "Certificates to delete",
			required: true,
			content: { "application/json": { schema: BulkDeleteCertificatesSchema } },
		},
	},
	responses: {
		200: {
			description: "How many were archived",
			content: { "application/json": { schema: BulkDeleteResponseSchema } },
		},
		...openApiErrorResponses,
	},
});

export const registerPostBulkDeleteCertificates = (api: typeof certificatesApi) =>
	api.openapi(route, async (c) => {
		const ids = [...new Set(c.req.valid("json").ids)];
		const deleted = await archiveMany(ids, c.get("workspace").id);
		if (deleted > 0) {
			await invalidateCertificateCache();
			await publishWorkspaceEvent(c.get("workspace").id, {
				type: "certificates.changed",
				reason: "deleted",
				count: deleted,
				actorId: c.get("user").id,
			});
		}
		return c.json({ deleted }, 200);
	});
