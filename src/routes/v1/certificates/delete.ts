import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { archiveMany, findById } from "@/repositories/certificate";
import { announceCertificateChange } from "@/services/activity-service";
import { invalidateCertificateCache } from "./cache";
import { deleteScopeFor } from "./delete-scope";
import type { certificatesApi } from "./index";
import { CertificateIdParamSchema } from "./schema";

const route = createRoute({
	method: "delete",
	tags: ["certificate"],
	summary: "Delete a certificate",
	description:
		"Archives the certificate: it disappears from lists and its verification page stops working. It still counts toward the plan's certificate usage. Owners can delete any certificate; admins only ones they created that are not issued (draft, scheduled, waiting for approval, rejected or expired).",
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
		const id = c.req.valid("param").id;
		const workspaceId = c.get("workspace").id;
		const scope = deleteScopeFor(c);
		const archived = await archiveMany([id], workspaceId, undefined, scope);
		if (archived === 0) {
			if (scope.kind !== "all" && (await findById(id, workspaceId))) {
				throw new OpenStatusApiError({
					code: "FORBIDDEN",
					message: "You can only delete certificates you created that haven't been issued",
				});
			}
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Certificate not found" });
		}
		await invalidateCertificateCache();
		await announceCertificateChange({
			workspaceId: c.get("workspace").id,
			actorId: c.get("user").id,
			type: "deleted",
			count: 1,
		});
		return c.body(null, 204);
	});
