import { createRoute } from "@hono/zod-openapi";
import { openApiErrorResponses } from "@/libs/errors/errorResponses";
import { OpenStatusApiError } from "@/libs/errors/main-util";
import { getObjectBytes } from "@/libs/s3";
import { requirePermission } from "@/middlewares/rbac";
import { findById } from "@/repositories/data-export";
import type { exportsApi } from "./index";
import { ExportFileResponseSchema, ExportIdParamSchema } from "./schema";

const route = createRoute({
	method: "get",
	tags: ["export"],
	summary: "Download an export again",
	description:
		"Streams one of the caller's exports from storage. Someone else's export, or one past its expiry, is 404. 403 if the owner turned off export for the caller.",
	path: "/{id}/download",
	middleware: [
		requirePermission("export", "view"),
		requirePermission("certificate", "export"),
	] as const,
	request: { params: ExportIdParamSchema },
	responses: {
		200: {
			description: "The exported file (attachment)",
			content: {
				"application/zip": { schema: ExportFileResponseSchema },
				"text/csv": { schema: ExportFileResponseSchema },
				"application/json": { schema: ExportFileResponseSchema },
			},
		},
		...openApiErrorResponses,
	},
});

export const registerGetExportDownload = (api: typeof exportsApi) =>
	api.openapi(route, async (c) => {
		const row = await findById(c.req.valid("param").id, c.get("workspace").id, c.get("user").id);
		if (!row) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Export not found or expired" });
		}
		const bytes = await getObjectBytes(row.storageKey);
		if (!bytes) {
			throw new OpenStatusApiError({ code: "NOT_FOUND", message: "Export not found or expired" });
		}
		return c.body(new Uint8Array(bytes), 200, {
			"Content-Type": row.contentType,
			"Content-Disposition": `attachment; filename="${row.fileName}"`,
			"Cache-Control": "private, no-store",
		});
	});
