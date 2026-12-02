import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { requirePermission } from "@/middlewares/rbac";
import { findByIds } from "@/repositories/certificate";
import { exportCertificates, MAX_RENDERED_EXPORT } from "@/services/certificate-export-service";
import { saveExport } from "@/services/data-export-service";
import type { certificatesApi } from "./index";
import { BinaryResponseSchema, BulkExportCertificatesSchema } from "./schema";

const route = createRoute({
	method: "post",
	tags: ["certificate"],
	summary: "Export certificates",
	description: `Downloads the selected certificates: CSV or JSON data, or a ZIP of PDFs or 300 dpi PNGs (at most ${MAX_RENDERED_EXPORT}). Ids that don't exist in the workspace or were deleted are skipped. A copy is kept in the caller's Export History (GET /v1/exports). Runs in the request until exports move to a worker.`,
	path: "/bulk-export",
	middleware: [requirePermission("certificate", "export")] as const,
	request: {
		body: {
			description: "Certificates and format",
			required: true,
			content: { "application/json": { schema: BulkExportCertificatesSchema } },
		},
	},
	responses: {
		200: {
			description: "The export file (attachment)",
			content: {
				"application/zip": { schema: BinaryResponseSchema },
				"text/csv": { schema: BinaryResponseSchema },
				"application/json": { schema: BinaryResponseSchema },
			},
		},
		...openApiErrorResponses,
	},
});

export const registerPostBulkExportCertificates = (api: typeof certificatesApi) =>
	api.openapi(route, async (c) => {
		const { ids, format } = c.req.valid("json");
		const unique = [...new Set(ids)];
		if ((format === "pdf" || format === "png") && unique.length > MAX_RENDERED_EXPORT) {
			throw new OpenStatusApiError({
				code: "BAD_REQUEST",
				message: `Export at most ${MAX_RENDERED_EXPORT} certificates as ${format.toUpperCase()} at a time, or choose CSV.`,
			});
		}
		const certificates = await findByIds(unique, c.get("workspace").id);
		if (certificates.length === 0) {
			throw new OpenStatusApiError({
				code: "NOT_FOUND",
				message: "None of these certificates exist",
			});
		}
		const file = await exportCertificates(certificates, format);
		await saveExport({
			workspaceId: c.get("workspace").id,
			userId: c.get("user").id,
			format,
			itemCount: certificates.length,
			file,
		});
		return c.body(new Uint8Array(file.bytes), 200, {
			"Content-Type": file.contentType,
			"Content-Disposition": `attachment; filename="${file.fileName}"`,
			"Cache-Control": "private, no-store",
		});
	});
