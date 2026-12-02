import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { requirePermission } from "@/middlewares/rbac";
import { archiveMany } from "@/repositories/certificate";
import { announceCertificateChange } from "@/services/activity-service";
import { invalidateCertificateCache } from "./cache";
import { deleteScopeFor } from "./delete-scope";
import type { certificatesApi } from "./index";
import { BulkDeleteCertificatesSchema, BulkDeleteResponseSchema } from "./schema";

const route = createRoute({
	method: "post",
	tags: ["certificate"],
	summary: "Delete certificates",
	description:
		"Archives up to 1000 certificates in one request. Ids that don't exist in the workspace or are already deleted are skipped. Owners can delete any certificate; admins only ones they created that are not issued (draft, scheduled, waiting for approval, rejected or expired).",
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
		// ids the caller may not delete are skipped, like missing ones
		const deleted = await archiveMany(ids, c.get("workspace").id, undefined, deleteScopeFor(c));
		if (deleted > 0) {
			await invalidateCertificateCache();
			await announceCertificateChange({
				workspaceId: c.get("workspace").id,
				actorId: c.get("user").id,
				type: "deleted",
				count: deleted,
			});
		}
		return c.json({ deleted }, 200);
	});
